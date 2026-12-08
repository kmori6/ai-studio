use std::time::Duration;

use axum::{
    Json, Router,
    body::Body,
    extract::{DefaultBodyLimit, State},
    http::{StatusCode, header},
    response::Response,
    routing::post,
};
use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use super::{ApiError, NETWORK_FAILURE, State as AppState};
use crate::{
    application::Lease,
    domain::model::Service,
    infrastructure::compose::{LLM_CLOUD_HTTP, LLM_HTTP},
};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/llm/local", post(local))
        .route("/api/llm/cloud", post(cloud))
        .layer(DefaultBodyLimit::max(512 * 1024))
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
    let lease = state.studio.session(Service::Llm, None).await?;
    let response = state
        .http
        .post(format!("{LLM_HTTP}/v1/chat/completions"))
        .bearer_auth(&state.internal_token)
        .json(&body)
        .send()
        .await
        .map_err(|_| NETWORK_FAILURE)?;
    relay(response, Some(lease)).await
}

async fn cloud(
    State(state): State<AppState>,
    Json(chat): Json<Value>,
) -> Result<Response, ApiError> {
    state.llm_cloud.ensure(&state.http, &state.internal_token).await
        .map_err(|_| ApiError(
            StatusCode::SERVICE_UNAVAILABLE,
            "OpenAI 接続用コンテナを起動できませんでした。イメージのビルドと Docker の状態を確認してください。",
        ))?;
    let response = state
        .http
        .post(format!("{LLM_CLOUD_HTTP}/chat"))
        .bearer_auth(&state.internal_token)
        .json(&chat)
        .send()
        .await
        .map_err(|_| NETWORK_FAILURE)?;
    relay(response, None).await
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
    if !response
        .headers()
        .get(header::CONTENT_TYPE)
        .is_some_and(|header| header.as_bytes().starts_with(b"text/event-stream"))
    {
        return Err(NETWORK_FAILURE);
    }
    let stream = response.bytes_stream().map(move |chunk| {
        // The GPU remains reserved until streaming ends or the browser disconnects.
        let _lease = &lease;
        chunk
    });
    Ok(Response::builder()
        .header(header::CONTENT_TYPE, "text/event-stream")
        .header(header::CACHE_CONTROL, "no-cache")
        .body(Body::from_stream(stream))
        .expect("valid streaming response"))
}
