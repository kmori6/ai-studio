use std::time::Duration;

use axum::{
    Json, Router,
    body::Body,
    extract::{DefaultBodyLimit, State, ws::WebSocketUpgrade},
    http::{StatusCode, header::CONTENT_TYPE},
    response::Response,
    routing::{get, post},
};
use serde_json::Value;

use super::{ApiError, State as AppState, socket};
use crate::{
    domain::model::Service,
    infrastructure::compose::{FULL_DUPLEX_CLOUD_HTTP, FULL_DUPLEX_WS},
};

const MAX_REFERENCE_BYTES: usize = 12 * 1024 * 1024;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/full-duplex/pcm", get(stream))
        .route(
            "/api/full-duplex/openai",
            post(cloud_session).layer(DefaultBodyLimit::max(48 * 1024)),
        )
}

async fn stream(State(state): State<AppState>, ws: WebSocketUpgrade) -> Response {
    ws.max_frame_size(MAX_REFERENCE_BYTES)
        .max_message_size(MAX_REFERENCE_BYTES)
        .on_upgrade(move |mut browser| async move {
            let result = async {
                let _lease = tokio::select! {
                    lease = state.studio.session(Service::FullDuplex, None) => lease?,
                    // The client waits for the server's initialize message before sending audio.
                    _ = browser.recv() => return Ok(()),
                };
                socket::relay(&mut browser, FULL_DUPLEX_WS, &state.internal_token).await
            }
            .await;
            socket::finish(browser, result).await;
        })
}

async fn cloud_session(
    State(state): State<AppState>,
    Json(offer): Json<Value>,
) -> Result<Response, ApiError> {
    let unavailable = ApiError(
        StatusCode::SERVICE_UNAVAILABLE,
        "GPT-Live のコンテナに接続できません。イメージのビルドと Docker を確認してください。",
    );
    state
        .full_duplex_cloud
        .ensure(&state.http, &state.internal_token)
        .await
        .map_err(|_| unavailable)?;
    let disconnected = ApiError(StatusCode::BAD_GATEWAY, "GPT-Live に接続できませんでした。");
    let response = state
        .http
        .post(format!("{FULL_DUPLEX_CLOUD_HTTP}/session"))
        .bearer_auth(&state.internal_token)
        .json(&offer)
        .timeout(Duration::from_secs(25))
        .send()
        .await
        .map_err(|_| disconnected)?;
    let status = response.status();
    let body = response.bytes().await.map_err(|_| {
        ApiError(
            StatusCode::BAD_GATEWAY,
            "GPT-Live の接続情報を読み取れませんでした。",
        )
    })?;
    Ok(Response::builder()
        .status(status)
        .header(CONTENT_TYPE, "application/json")
        .body(Body::from(body))
        .expect("valid cloud session response"))
}
