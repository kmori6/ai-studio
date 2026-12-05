use axum::{
    Router,
    extract::{Request, State, ws::WebSocketUpgrade},
    http::StatusCode,
    response::Response,
    routing::{get, post},
};

use super::{ApiError, State as AppState, multipart_body, send_multipart, socket};
use crate::infrastructure::compose::{VAP_HTTP, VAP_WS};

const UPLOAD_LIMIT: usize = 33 * 1024 * 1024;
const AUDIO_ERROR: &str = "32 MB 以下の音声ファイルを選んでください。";
const NOT_READY: ApiError = ApiError(
    StatusCode::SERVICE_UNAVAILABLE,
    "VAP を起動できませんでした。Docker と VAP イメージのビルドを確認してください。",
);

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/vap/analyze", post(analyze))
        .route("/api/vap/stream", get(stream))
}

async fn analyze(State(state): State<AppState>, request: Request) -> Result<Response, ApiError> {
    let (content_type, body) = multipart_body(request, UPLOAD_LIMIT, AUDIO_ERROR).await?;
    state
        .vap
        .ensure(&state.http, &state.internal_token)
        .await
        .map_err(|_| NOT_READY)?;
    send_multipart(&state, &format!("{VAP_HTTP}/analyze"), content_type, body).await
}

async fn stream(State(state): State<AppState>, ws: WebSocketUpgrade) -> Response {
    ws.max_frame_size(16384)
        .max_message_size(16384)
        .on_upgrade(move |mut browser| async move {
            let result = async {
                tokio::select! {
                    ready = state.vap.ensure(&state.http, &state.internal_token) => {
                        ready.map_err(|_| NOT_READY)?;
                    }
                    _ = browser.recv() => return Ok(()),
                }
                socket::relay(
                    &mut browser,
                    &format!("{VAP_WS}/stream"),
                    &state.internal_token,
                )
                .await
            }
            .await;
            socket::finish(browser, result).await;
        })
}
