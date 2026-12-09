use std::time::Duration;

use axum::{
    Router,
    extract::{Request, State},
    response::Response,
    routing::post,
};

use super::{
    ApiError, State as AppState, forward_multipart_with_timeout, multipart_body,
    send_multipart_with_timeout,
};
use crate::{
    application::StudioError,
    domain::model::Service,
    infrastructure::compose::{VIDEO_CLOUD_HTTP, VIDEO_HTTP},
};

const INPUT_LIMIT: usize = 9 * 1024 * 1024;
const INPUT_ERROR: &str = "動画の説明と、8 MiB 以下の参照画像を確認してください。";

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/video-generation/local", post(local))
        .route("/api/video-generation/cloud", post(cloud))
}

async fn local(State(state): State<AppState>, request: Request) -> Result<Response, ApiError> {
    forward_multipart_with_timeout(
        state,
        request,
        Service::VideoGeneration,
        format!("{VIDEO_HTTP}/generate"),
        INPUT_LIMIT,
        INPUT_ERROR,
        Duration::from_secs(1800),
    )
    .await
}

async fn cloud(State(state): State<AppState>, request: Request) -> Result<Response, ApiError> {
    let (content_type, body) = multipart_body(request, INPUT_LIMIT, INPUT_ERROR).await?;
    state
        .video_cloud
        .ensure(&state.http, &state.internal_token)
        .await
        .map_err(StudioError::Runtime)?;
    send_multipart_with_timeout(
        &state,
        &format!("{VIDEO_CLOUD_HTTP}/generate"),
        content_type,
        body,
        Duration::from_secs(510),
    )
    .await
}
