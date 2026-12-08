use axum::{
    Router,
    extract::{Request, State},
    response::Response,
    routing::post,
};

use super::{ApiError, State as AppState, forward_multipart};
use crate::{domain::model::Service, infrastructure::compose::SPEECH_ENHANCEMENT_HTTP};

pub fn router() -> Router<AppState> {
    Router::new().route("/api/speech-enhancement/enhance", post(enhance))
}

async fn enhance(State(state): State<AppState>, request: Request) -> Result<Response, ApiError> {
    forward_multipart(
        state,
        request,
        Service::SpeechEnhancement,
        format!("{SPEECH_ENHANCEMENT_HTTP}/enhance"),
        33 * 1024 * 1024,
        "音声ファイルは 32 MB 以下にしてください。",
    )
    .await
}
