use axum::{
    Router,
    extract::{Request, State},
    response::Response,
    routing::post,
};

use super::{ApiError, State as AppState, forward_multipart, multipart_body, send_multipart};
use crate::{
    application::StudioError,
    domain::model::Service,
    infrastructure::compose::{IMAGE_CLOUD_HTTP, IMAGE_HTTP},
};

const BODY_LIMIT: usize = 64 * 1024;
const INPUT_ERROR: &str = "画像生成の入力を確認してください。";

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/image-generation/local", post(local))
        .route("/api/image-generation/cloud", post(cloud))
}

async fn local(State(state): State<AppState>, request: Request) -> Result<Response, ApiError> {
    forward_multipart(
        state,
        request,
        Service::ImageGeneration,
        format!("{IMAGE_HTTP}/generate"),
        BODY_LIMIT,
        INPUT_ERROR,
    )
    .await
}

async fn cloud(State(state): State<AppState>, request: Request) -> Result<Response, ApiError> {
    let (content_type, body) = multipart_body(request, BODY_LIMIT, INPUT_ERROR).await?;
    state
        .image_cloud
        .ensure(&state.http, &state.internal_token)
        .await
        .map_err(StudioError::Runtime)?;
    send_multipart(
        &state,
        &format!("{IMAGE_CLOUD_HTTP}/generate"),
        content_type,
        body,
    )
    .await
}
