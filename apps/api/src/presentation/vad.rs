use axum::{
    Router,
    extract::{Query, Request, State, ws::WebSocketUpgrade},
    http::StatusCode,
    response::Response,
    routing::{get, post},
};
use serde::Deserialize;

use super::{ApiError, State as AppState, multipart_body, send_multipart, socket};
use crate::infrastructure::compose::{VAD_HTTP, VAD_WS};

const UPLOAD_LIMIT: usize = 33 * 1024 * 1024;
const AUDIO_ERROR: &str = "32 MB 以下の音声ファイルを選んでください。";
const NOT_READY: ApiError = ApiError(
    StatusCode::SERVICE_UNAVAILABLE,
    "VAD を起動できませんでした。Docker と VAD イメージのビルドを確認してください。",
);

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/vad/analyze", post(analyze))
        .route("/api/vad/stream", get(stream))
}

async fn analyze(State(state): State<AppState>, request: Request) -> Result<Response, ApiError> {
    let (content_type, body) = multipart_body(request, UPLOAD_LIMIT, AUDIO_ERROR).await?;
    state
        .vad
        .ensure(&state.http, &state.internal_token)
        .await
        .map_err(|_| NOT_READY)?;
    let url = format!("{VAD_HTTP}/analyze");
    send_multipart(&state, &url, content_type, body).await
}

#[derive(Deserialize)]
struct Options {
    threshold: Option<f32>,
}

async fn stream(
    State(state): State<AppState>,
    Query(options): Query<Options>,
    ws: WebSocketUpgrade,
) -> Result<Response, ApiError> {
    let threshold = options.threshold.unwrap_or(0.5);
    if !(0.1..=0.9).contains(&threshold) {
        return Err(ApiError(
            StatusCode::UNPROCESSABLE_ENTITY,
            "発話のしきい値は 0.10〜0.90 の範囲で指定してください。",
        ));
    }
    Ok(ws
        .max_frame_size(8192)
        .max_message_size(8192)
        .on_upgrade(move |mut browser| async move {
            let result = async {
                tokio::select! {
                    ready = state.vad.ensure(&state.http, &state.internal_token) => {
                        ready.map_err(|_| NOT_READY)?;
                    }
                    // The browser waits for the detector to send its ready event.
                    _ = browser.recv() => return Ok(()),
                }
                let url = format!("{VAD_WS}/stream?threshold={threshold}");
                socket::relay(&mut browser, &url, &state.internal_token).await
            }
            .await;
            socket::finish(browser, result).await;
        }))
}
