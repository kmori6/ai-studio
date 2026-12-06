use std::sync::Arc;

use axum::{
    Router,
    extract::{Request, State, ws::WebSocketUpgrade},
    http::StatusCode,
    response::Response,
    routing::{get, post},
};

use super::{ApiError, State as AppState, multipart_body, send_multipart, socket};
use crate::infrastructure::compose::OnDemandCompose;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/asr/cloud/transcribe", post(transcribe))
        .route("/api/asr/cloud/stream", get(asr_stream))
        .route("/api/translation/cloud/stream", get(translation_stream))
        .route("/api/decision/cloud/decide", post(decide))
}

async fn ready(state: &AppState, service: &OnDemandCompose) -> Result<(), ApiError> {
    service
        .ensure(&state.http, &state.internal_token)
        .await
        .map_err(|_| {
            ApiError(
                StatusCode::SERVICE_UNAVAILABLE,
                "クラウド用コンテナを起動できません。イメージのビルドと Docker を確認してください。",
            )
        })
}

async fn forward(
    state: &AppState,
    service: &OnDemandCompose,
    request: Request,
    path: &str,
    limit: usize,
    detail: &'static str,
) -> Result<Response, ApiError> {
    let (content_type, body) = multipart_body(request, limit, detail).await?;
    ready(state, service).await?;
    send_multipart(
        state,
        &format!("{}{path}", service.origin),
        content_type,
        body,
    )
    .await
}

async fn transcribe(State(state): State<AppState>, request: Request) -> Result<Response, ApiError> {
    forward(
        &state,
        &state.asr_cloud,
        request,
        "/transcribe",
        26 * 1024 * 1024,
        "音声と認識設定を確認してください。ファイルは25 MBまでです。",
    )
    .await
}

async fn decide(State(state): State<AppState>, request: Request) -> Result<Response, ApiError> {
    forward(
        &state,
        &state.decision_cloud,
        request,
        "/decide",
        21 * 1024 * 1024,
        "素材と質問を確認してください。画像は20 MBまでです。",
    )
    .await
}

fn stream(state: AppState, service: Arc<OnDemandCompose>, ws: WebSocketUpgrade) -> Response {
    ws.max_frame_size(65_536)
        .max_message_size(65_536)
        .on_upgrade(move |mut browser| async move {
            let result = async {
                ready(&state, &service).await?;
                let url = service.origin.replacen("http://", "ws://", 1);
                socket::relay(
                    &mut browser,
                    &format!("{url}/stream"),
                    &state.internal_token,
                )
                .await
            }
            .await;
            socket::finish(browser, result).await;
        })
}

async fn asr_stream(State(state): State<AppState>, ws: WebSocketUpgrade) -> Response {
    stream(state.clone(), state.asr_cloud, ws)
}

async fn translation_stream(State(state): State<AppState>, ws: WebSocketUpgrade) -> Response {
    stream(state.clone(), state.translation_cloud, ws)
}
