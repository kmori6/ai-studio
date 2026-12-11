use std::time::Duration;

use axum::{
    Json, Router,
    body::Body,
    extract::{DefaultBodyLimit, Query, State, ws::WebSocketUpgrade},
    http::{HeaderMap, StatusCode, header},
    response::Response,
    routing::{get, post},
};
use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use super::{ApiError, NETWORK_FAILURE, State as AppState, socket};
use crate::{
    application::Lease,
    domain::model::Service,
    infrastructure::compose::{LLM_CLOUD_HTTP, LLM_HTTP},
};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/llm/local", post(local))
        .layer(DefaultBodyLimit::max(512 * 1024))
        .merge(
            Router::new()
                .route("/api/llm/local/responses", post(local_responses))
                .route(
                    "/api/llm/local/responses/input_tokens",
                    post(local_input_tokens),
                )
                .route("/api/llm/cloud", post(cloud))
                .route("/api/llm/cloud/operations", post(cloud_operations))
                .route("/api/llm/cloud/websocket", get(cloud_websocket))
                .layer(DefaultBodyLimit::max(64 * 1024 * 1024)),
        )
}

#[derive(Deserialize)]
struct LocalChat {
    messages: Vec<Message>,
    settings: Sampling,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
enum Role {
    System,
    User,
    Assistant,
}

#[derive(Deserialize, Serialize)]
struct Message {
    role: Role,
    content: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    reasoning_content: Option<String>,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
enum Reasoning {
    Off,
    Low,
    High,
    Xhigh,
}

#[derive(Deserialize)]
struct Sampling {
    temperature: f32,
    top_p: f32,
    top_k: u32,
    min_p: f32,
    presence_penalty: f32,
    repeat_penalty: f32,
    reasoning_effort: Reasoning,
    preserve_thinking: bool,
    max_tokens: Option<u32>,
}

impl Sampling {
    fn valid(&self) -> bool {
        (0.0..=2.0).contains(&self.temperature)
            && (0.0..=1.0).contains(&self.top_p)
            && self.top_k <= 10_000
            && (0.0..=1.0).contains(&self.min_p)
            && (-2.0..=2.0).contains(&self.presence_penalty)
            && (0.1..=2.0).contains(&self.repeat_penalty)
            && self.max_tokens.is_none_or(|n| (1..=131_072).contains(&n))
    }
}

async fn local(
    State(state): State<AppState>,
    Json(chat): Json<LocalChat>,
) -> Result<Response, ApiError> {
    if !chat.settings.valid()
        || chat.messages.len() > 200
        || !chat
            .messages
            .last()
            .is_some_and(|m| matches!(m.role, Role::User) && !m.content.trim().is_empty())
    {
        return Err(ApiError(
            StatusCode::UNPROCESSABLE_ENTITY,
            "メッセージか生成設定を確認してください。",
        ));
    }
    let settings = chat.settings;
    let mut body = json!({
        "model": "qwen4-35b-a3b",
        "messages": chat.messages,
        "temperature": settings.temperature,
        "top_p": settings.top_p,
        "top_k": settings.top_k,
        "min_p": settings.min_p,
        "presence_penalty": settings.presence_penalty,
        "repeat_penalty": settings.repeat_penalty,
        "reasoning_effort": settings.reasoning_effort,
        "stream": true,
        "chat_template_kwargs": { "preserve_thinking": settings.preserve_thinking },
    });
    if let Some(max_tokens) = settings.max_tokens {
        body["max_tokens"] = json!(max_tokens);
    }
    forward_local(state, "chat/completions", body).await
}

async fn local_responses(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> Result<Response, ApiError> {
    forward_local(state, "responses", local_response_body(body)?).await
}

async fn local_input_tokens(
    State(state): State<AppState>,
    Json(body): Json<Value>,
) -> Result<Response, ApiError> {
    forward_local(state, "responses/input_tokens", local_response_body(body)?).await
}

fn local_response_body(mut body: Value) -> Result<Value, ApiError> {
    let invalid = |message| ApiError(StatusCode::UNPROCESSABLE_ENTITY, message);
    let options = body
        .as_object_mut()
        .ok_or_else(|| invalid("リクエストには JSON オブジェクトを指定してください。"))?;
    if options
        .get("input")
        .is_none_or(|input| !input.is_string() && !input.is_array())
    {
        return Err(invalid(
            "input には文字列か入力項目の配列を指定してください。",
        ));
    }
    if ["store", "background"]
        .iter()
        .any(|key| options.get(*key) == Some(&Value::Bool(true)))
        || ["previous_response_id", "conversation"]
            .iter()
            .any(|key| options.get(*key).is_some_and(|value| !value.is_null()))
    {
        return Err(invalid(
            "ローカルでは会話履歴を input に含めてください。レスポンスのサーバー保存とバックグラウンド実行は利用できません。",
        ));
    }
    if let Some(tools) = options.get("tools") {
        if tools
            .as_array()
            .is_none_or(|tools| tools.iter().any(|tool| tool["type"] != "function"))
        {
            return Err(invalid(
                "ローカルの tools には type が function のツール定義を指定してください。",
            ));
        }
    }
    options.insert("model".into(), json!("qwen4-35b-a3b"));
    if let Some(extra) = options.get_mut("extra_params") {
        let extra = extra
            .as_object_mut()
            .ok_or_else(|| invalid("extra_params には JSON オブジェクトを指定してください。"))?;
        if ["messages", "model", "stream", "tools", "tool_choice"]
            .iter()
            .any(|key| extra.contains_key(*key))
        {
            return Err(invalid(
                "通信方式とツールは Responses API の項目で指定してください。",
            ));
        }
    }
    if let Some(choice) = options.get_mut("tool_choice") {
        // The pinned llama.cpp Responses adapter uses Chat Completions tool-choice shapes.
        if choice["type"] == "function" {
            if let Some(name) = choice.get("name") {
                *choice = json!({ "type": "function", "function": { "name": name } });
            }
        } else if choice["type"] == "allowed_tools" && choice.get("allowed_tools").is_none() {
            if let Some(tools) = choice.get("tools").and_then(Value::as_array) {
                let tools: Vec<_> = tools
                    .iter()
                    .map(|tool| {
                        if tool["type"] == "function" && tool.get("name").is_some() {
                            json!({ "type": "function", "function": { "name": tool["name"] } })
                        } else {
                            tool.clone()
                        }
                    })
                    .collect();
                *choice = json!({
                    "type": "allowed_tools",
                    "allowed_tools": { "mode": choice["mode"], "tools": tools }
                });
            }
        }
    }
    Ok(body)
}

async fn forward_local(state: AppState, path: &str, body: Value) -> Result<Response, ApiError> {
    let lease = state.studio.session(Service::Llm, None).await?;
    let response = state
        .http
        .post(format!("{LLM_HTTP}/v1/{path}"))
        .bearer_auth(&state.internal_token)
        .json(&body)
        .send()
        .await
        .map_err(|_| NETWORK_FAILURE)?;
    relay(response, Some(lease)).await
}

async fn cloud(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(chat): Json<Value>,
) -> Result<Response, ApiError> {
    forward_cloud(state, "chat", chat, headers).await
}

async fn cloud_operations(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(operation): Json<Value>,
) -> Result<Response, ApiError> {
    forward_cloud(state, "operations", operation, headers).await
}

async fn cloud_ready(state: &AppState) -> Result<(), ApiError> {
    state.llm_cloud.ensure(&state.http, &state.internal_token).await
        .map_err(|_| ApiError(
            StatusCode::SERVICE_UNAVAILABLE,
            "クラウド LLM を起動できませんでした。イメージのビルドと Docker の状態を確認してください。",
        ))
}

async fn forward_cloud(
    state: AppState,
    path: &str,
    body: Value,
    headers: HeaderMap,
) -> Result<Response, ApiError> {
    cloud_ready(&state).await?;
    let beta_header = "x-studio-responses-beta";
    let mut request = state
        .http
        .post(format!("{LLM_CLOUD_HTTP}/{path}"))
        .bearer_auth(&state.internal_token)
        .json(&body);
    if headers
        .get(beta_header)
        .is_some_and(|value| value == "multi-agent")
    {
        request = request.header(beta_header, "multi-agent");
    }
    let response = request.send().await.map_err(|_| NETWORK_FAILURE)?;
    relay(response, None).await
}

#[derive(Deserialize)]
struct SocketOptions {
    #[serde(default)]
    multi_agent: bool,
}

async fn cloud_websocket(
    State(state): State<AppState>,
    Query(options): Query<SocketOptions>,
    ws: WebSocketUpgrade,
) -> Response {
    ws.on_upgrade(move |mut browser| async move {
        let result = async {
            cloud_ready(&state).await?;
            let origin = LLM_CLOUD_HTTP.replacen("http://", "ws://", 1);
            let url = format!("{origin}/websocket?multi_agent={}", options.multi_agent);
            socket::relay(&mut browser, &url, &state.internal_token).await
        }
        .await;
        socket::finish(browser, result).await;
    })
}

async fn relay(response: reqwest::Response, lease: Option<Lease>) -> Result<Response, ApiError> {
    let status = response.status();
    if !status.is_success() {
        let error: Value = tokio::time::timeout(Duration::from_secs(5), response.json())
            .await
            .ok()
            .and_then(Result::ok)
            .unwrap_or_default();
        let detail = error["detail"]
            .as_str()
            .or_else(|| error["error"]["message"].as_str())
            .unwrap_or("生成を開始できませんでした。入力とモデルの状態を確認してください。");
        return Ok(axum::response::IntoResponse::into_response((
            status,
            Json(json!({ "detail": detail })),
        )));
    }
    let content_type = response
        .headers()
        .get(header::CONTENT_TYPE)
        .filter(|value| {
            value.as_bytes().starts_with(b"text/event-stream")
                || value.as_bytes().starts_with(b"application/json")
        })
        .cloned()
        .ok_or(NETWORK_FAILURE)?;
    let stream = response.bytes_stream().map(move |chunk| {
        // The GPU remains reserved until the response ends or the browser disconnects.
        let _lease = &lease;
        chunk
    });
    Ok(Response::builder()
        .status(status)
        .header(header::CONTENT_TYPE, content_type)
        .header(header::CACHE_CONTROL, "no-cache")
        .body(Body::from_stream(stream))
        .expect("valid streaming response"))
}
