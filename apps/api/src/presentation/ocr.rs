use axum::{
    Router,
    extract::{Request, State},
    response::Response,
    routing::post,
};

use super::{ApiError, State as AppState, forward_multipart};
use crate::{domain::model::Service, infrastructure::compose::OCR_HTTP};

pub fn router() -> Router<AppState> {
    Router::new().route("/api/ocr/parse", post(parse))
}

async fn parse(State(state): State<AppState>, request: Request) -> Result<Response, ApiError> {
    forward_multipart(
        state,
        request,
        Service::Ocr,
        format!("{OCR_HTTP}/parse"),
        21 * 1024 * 1024,
        "20 MB 以下の画像または PDF を選んでください。",
    )
    .await
}
