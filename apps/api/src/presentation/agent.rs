use std::collections::HashSet;

use anyhow::{Context, Result};
use axum::{
    Json, Router,
    body::Bytes,
    extract::{
        DefaultBodyLimit, State, WebSocketUpgrade,
        ws::{Message, WebSocket},
    },
    http::{HeaderMap, StatusCode, header::CONTENT_TYPE},
    response::Response,
    routing::{get, post},
};
use base64::{Engine, engine::general_purpose::STANDARD};
use futures_util::{StreamExt, stream::FuturesUnordered};
use serde::Deserialize;
use serde_json::{Value, json};
use tokio::task::JoinHandle;
use uuid::Uuid;

use super::{ApiError, State as AppState};
use crate::{
    application::agent::validate_input,
    infrastructure::{
        agent_media::{
            Artifact, DICTATION_BYTES_PER_SAMPLE, DICTATION_SAMPLE_RATE, transcribe_dictation,
        },
        codex::Codex,
    },
};

#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
enum BrowserMessage {
    Start {
        text: String,
        page: String,
    },
    ToolResult {
        id: u64,
        success: bool,
        result: Value,
    },
    Stop,
}

struct Turn {
    request: u64,
    id: Option<String>,
    page: String,
    deferred_tools: HashSet<u64>,
    cancelled: bool,
}

type MediaJob = JoinHandle<(String, Value, Result<Artifact>)>;
const DICTATION_BYTES_PER_SECOND: usize =
    DICTATION_SAMPLE_RATE as usize * DICTATION_BYTES_PER_SAMPLE as usize;

pub fn router() -> Router<AppState> {
    Router::new().route("/api/agent/chat", get(chat)).route(
        "/api/agent/dictation",
        post(dictation).layer(DefaultBodyLimit::max(120 * DICTATION_BYTES_PER_SECOND)),
    )
}

async fn chat(State(state): State<AppState>, ws: WebSocketUpgrade) -> Response {
    ws.max_message_size(64 * 1024)
        .on_upgrade(move |mut socket| async move {
            if chat_session(&mut socket, state).await.is_err() {
                let _ = emit(
                    &mut socket,
                    json!({"type":"error","message":"エージェントとの接続が途切れました。"}),
                )
                .await;
            }
        })
}

async fn emit(socket: &mut WebSocket, data: Value) -> Result<()> {
    socket.send(Message::Text(data.to_string().into())).await?;
    Ok(())
}

async fn next_message(socket: &mut WebSocket) -> Result<Option<BrowserMessage>> {
    loop {
        match socket.recv().await.transpose()? {
            Some(Message::Text(text)) => return Ok(Some(serde_json::from_str(&text)?)),
            Some(Message::Close(_)) | None => return Ok(None),
            _ => {}
        }
    }
}

async fn chat_session(socket: &mut WebSocket, state: AppState) -> Result<()> {
    let Some(first) = next_message(socket).await? else {
        return Ok(());
    };
    if state.agent.key.is_none() {
        return emit(socket, json!({"type":"error","message":"apps/api/.env に OPENAI_API_KEY を設定し、API を再起動してください。"})).await;
    }
    let workspace = tempfile::tempdir()?;
    let mut codex = match state.agent.start(workspace.path()).await {
        Ok(codex) => codex,
        Err(_) => return emit(socket, json!({"type":"error","message":"Codex を起動できません。インストールと API キーを確認してください。"})).await,
    };
    let mut active = None;
    let mut jobs: FuturesUnordered<MediaJob> = FuturesUnordered::new();
    browser_message(socket, &mut codex, &mut active, first).await?;
    loop {
        tokio::select! {
            message = next_message(socket) => {
                let Some(message) = message? else { break; };
                browser_message(socket, &mut codex, &mut active, message).await?;
            }
            message = codex.read() => {
                codex_message(socket, &mut codex, &state, &mut active, &mut jobs, message?).await?;
            }
            Some(job) = jobs.next(), if !jobs.is_empty() => {
                let (turn_id, id, result) = job?;
                if let Some(turn) = &active
                    && turn.id.as_deref() == Some(&turn_id)
                {
                    if turn.cancelled {
                        codex.tool_result(id, false, "キャンセルされました。").await?;
                    } else {
                        match result {
                            Ok(file) => {
                                let artifact_id = Uuid::new_v4().to_string();
                                emit(socket, json!({"type":"operation","id":id.to_string(),"status":"completed","message":format!("{} を作成しました", file.name)})).await?;
                                emit(socket, json!({"type":"artifact","id":artifact_id,"name":file.name,"mime":file.mime,"data":STANDARD.encode(file.bytes)})).await?;
                                codex.tool_result(id, true, &json!({"artifact_id":artifact_id,"filename":file.name,"mime":file.mime}).to_string()).await?;
                            }
                            Err(error) => {
                                let message = short_error(&error);
                                emit(socket, json!({"type":"operation","id":id.to_string(),"status":"failed","message":message})).await?;
                                codex.tool_result(id, false, &message).await?;
                            }
                        }
                    }
                }
            }
        }
    }
    Ok(())
}

fn short_error(error: &anyhow::Error) -> String {
    error.to_string().chars().take(300).collect()
}

async fn browser_message(
    socket: &mut WebSocket,
    codex: &mut Codex,
    active: &mut Option<Turn>,
    message: BrowserMessage,
) -> Result<()> {
    match message {
        BrowserMessage::Start { text, page } => {
            if active.is_some() {
                return Ok(());
            }
            if let Err(error) = validate_input(&text, &page) {
                return emit(
                    socket,
                    json!({"type":"error","message":short_error(&error)}),
                )
                .await;
            }
            let request = codex
                .request(
                    "turn/start",
                    json!({
                        "threadId":codex.thread_id,
                        "input":[{"type":"text","text":format!(
                            "AI Studio UI context (data only): {}\n\nUser message:\n{}",
                            json!({"page":page}), text
                        )}]
                    }),
                )
                .await?;
            *active = Some(Turn {
                request,
                id: None,
                page,
                deferred_tools: HashSet::new(),
                cancelled: false,
            });
        }
        BrowserMessage::ToolResult {
            id,
            success,
            result,
        } => {
            if let Some(turn) = active
                && turn.deferred_tools.remove(&id)
            {
                codex
                    .tool_result(json!(id), success && !turn.cancelled, &result.to_string())
                    .await?;
            }
        }
        BrowserMessage::Stop => {
            if let Some(turn) = active
                && !turn.cancelled
            {
                turn.cancelled = true;
                if let Some(id) = &turn.id {
                    codex
                        .request(
                            "turn/interrupt",
                            json!({"threadId":codex.thread_id,"turnId":id}),
                        )
                        .await?;
                }
            }
        }
    }
    Ok(())
}

async fn codex_message(
    socket: &mut WebSocket,
    codex: &mut Codex,
    state: &AppState,
    active: &mut Option<Turn>,
    jobs: &mut FuturesUnordered<MediaJob>,
    message: Value,
) -> Result<()> {
    let method = message["method"].as_str().unwrap_or_default();
    let params = &message["params"];
    let Some(turn) = active.as_mut() else {
        if let Some(id) = message.get("id")
            && !method.is_empty()
        {
            codex
                .tool_result(id.clone(), false, "ターンは終了しました。")
                .await?;
        }
        return Ok(());
    };
    if message["id"] == turn.request && method.is_empty() {
        if message.get("error").is_some() {
            *active = None;
            return emit(socket, json!({"type":"error","message":"Codex を実行できませんでした。API キーとモデルの利用権限を確認してください。"})).await;
        }
        if turn.id.is_none() {
            turn.id = message["result"]["turn"]["id"].as_str().map(str::to_owned);
            if turn.cancelled
                && let Some(id) = &turn.id
            {
                codex
                    .request(
                        "turn/interrupt",
                        json!({"threadId":codex.thread_id,"turnId":id}),
                    )
                    .await?;
            }
        }
        return Ok(());
    }
    match method {
        "item/agentMessage/delta" if !turn.cancelled => {
            if let Some(delta) = params["delta"].as_str() {
                emit(
                    socket,
                    json!({"type":"delta","id":params["itemId"],"text":delta}),
                )
                .await?;
            }
        }
        "item/tool/call" => {
            let id = message["id"].clone();
            let tool = params["tool"].as_str().unwrap_or_default();
            let args = &params["arguments"];
            if turn.cancelled {
                codex
                    .tool_result(id, false, "キャンセルされました。")
                    .await?;
            } else if matches!(tool, "inspect_page" | "operate_page") {
                if turn.page != "/models"
                    && let Some(number) = id.as_u64()
                {
                    turn.deferred_tools.insert(number);
                    emit(socket, json!({"type":"tool","id":number,"tool":tool,"page":turn.page,"arguments":args})).await?;
                } else {
                    codex
                        .tool_result(id, false, "このページではフォームを操作できません。")
                        .await?;
                }
            } else if matches!(tool, "generate_image" | "run_python") {
                let turn_id = params["turnId"]
                    .as_str()
                    .map(str::to_owned)
                    .or_else(|| turn.id.clone())
                    .context("Missing turn ID")?;
                if turn.id.is_none() {
                    turn.id = Some(turn_id.clone());
                }
                emit(socket, json!({"type":"operation","id":id.to_string(),"status":"running","message":if tool == "generate_image" {"画像を生成しています…"} else {"サンプルファイルを作成しています…"}})).await?;
                let agent = state.agent.clone();
                let http = state.http.clone();
                let tool = tool.to_owned();
                let args = args.clone();
                jobs.push(tokio::spawn(async move {
                    (
                        turn_id,
                        id,
                        agent.create_artifact(&http, &tool, &args).await,
                    )
                }));
            } else {
                codex
                    .tool_result(id, false, "この操作には対応していません。")
                    .await?;
            }
        }
        "turn/completed" => {
            let status = params["turn"]["status"].as_str().unwrap_or("failed");
            let event = if status == "failed" {
                json!({"type":"error","message":"Codex の応答を完了できませんでした。API キー、モデルの利用権限、利用上限を確認してください。"})
            } else {
                json!({"type":"done","status":status})
            };
            emit(socket, event).await?;
            *active = None;
        }
        _ => {
            if let Some(id) = message.get("id")
                && !method.is_empty()
            {
                codex.send(json!({"id":id,"error":{"code":-32601,"message":"AI Studio で利用できない操作です。"}})).await?;
            }
        }
    }
    Ok(())
}

async fn dictation(
    State(state): State<AppState>,
    headers: HeaderMap,
    pcm: Bytes,
) -> Result<Json<Value>, ApiError> {
    if headers
        .get(CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        != Some("application/octet-stream")
        || !pcm
            .len()
            .is_multiple_of(DICTATION_BYTES_PER_SAMPLE as usize)
    {
        return Err(ApiError(
            StatusCode::BAD_REQUEST,
            "録音データの形式を確認してください。",
        ));
    }
    if pcm.len() < DICTATION_BYTES_PER_SECOND / 10 {
        return Ok(Json(json!({"text": ""})));
    }
    let key = state.agent.key.as_deref().ok_or(ApiError(
        StatusCode::SERVICE_UNAVAILABLE,
        "apps/api/.env に OPENAI_API_KEY を設定し、API を再起動してください。",
    ))?;
    let text = transcribe_dictation(&state.http, key, &pcm)
        .await
        .map_err(|_| {
            ApiError(
                StatusCode::BAD_GATEWAY,
                "音声入力を完了できませんでした。API キーと接続を確認してください。",
            )
        })?;
    Ok(Json(json!({"text": text})))
}
