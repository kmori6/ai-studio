use axum::{
    Router,
    extract::{Request, State},
    response::Response,
    routing::post,
};

use super::{ApiError, State as AppState, forward_multipart};
use crate::{domain::model::Service, infrastructure::compose::SPEECH_SEPARATION_HTTP};

pub fn router() -> Router<AppState> {
    Router::new().route("/api/speech-separation/separate", post(separate))
}

async fn separate(State(state): State<AppState>, request: Request) -> Result<Response, ApiError> {
    forward_multipart(
        state,
        request,
        Service::SpeechSeparation,
        format!("{SPEECH_SEPARATION_HTTP}/separate"),
        33 * 1024 * 1024,
        "音声ファイルは 32 MB 以下にしてください。",
    )
    .await
}
