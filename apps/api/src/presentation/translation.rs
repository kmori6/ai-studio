use axum::{
    Router,
    extract::{Request, State},
    response::Response,
    routing::post,
};

use super::{ApiError, State as AppState, forward_multipart};
use crate::{domain::model::Service, infrastructure::compose::TRANSLATION_HTTP};

pub fn router() -> Router<AppState> {
    Router::new().route("/api/translation/local/translate", post(translate))
}

async fn translate(State(state): State<AppState>, request: Request) -> Result<Response, ApiError> {
    forward_multipart(
        state,
        request,
        Service::Translation,
        format!("{TRANSLATION_HTTP}/translate"),
        11 * 1024 * 1024,
        "5 分以内の音声ファイルを選んでください。",
    )
    .await
}
