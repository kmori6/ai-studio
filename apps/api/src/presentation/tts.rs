use axum::{
    Router,
    extract::{Request, State},
    response::Response,
    routing::post,
};

use super::{ApiError, State as AppState, forward_multipart};
use crate::{domain::model::Service, infrastructure::compose::TTS_HTTP};

pub fn router() -> Router<AppState> {
    Router::new().route("/api/tts/synthesize", post(synthesize))
}

async fn synthesize(State(state): State<AppState>, request: Request) -> Result<Response, ApiError> {
    forward_multipart(
        state,
        request,
        Service::Tts,
        format!("{TTS_HTTP}/synthesize"),
        33 * 1024 * 1024,
        "添付音声の合計を 32 MB 以下にしてください。",
    )
    .await
}
