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
    infrastructure::compose::{MUSIC_CLOUD_HTTP, MUSIC_HTTP},
};

const INPUT_LIMIT: usize = 32 * 1024;
const INPUT_ERROR: &str = "曲の説明と歌詞の長さを確認してください。";

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/music-generation/local", post(local))
        .route("/api/music-generation/cloud", post(cloud))
}

async fn local(State(state): State<AppState>, request: Request) -> Result<Response, ApiError> {
    forward_multipart_with_timeout(
        state,
        request,
        Service::MusicGeneration,
        format!("{MUSIC_HTTP}/generate"),
        INPUT_LIMIT,
        INPUT_ERROR,
        Duration::from_secs(360),
    )
    .await
}

async fn cloud(State(state): State<AppState>, request: Request) -> Result<Response, ApiError> {
    let (content_type, body) = multipart_body(request, INPUT_LIMIT, INPUT_ERROR).await?;
    state
        .music_cloud
        .ensure(&state.http, &state.internal_token)
        .await
        .map_err(StudioError::Runtime)?;
    send_multipart_with_timeout(
        &state,
        &format!("{MUSIC_CLOUD_HTTP}/generate"),
        content_type,
        body,
        Duration::from_secs(320),
    )
    .await
}
