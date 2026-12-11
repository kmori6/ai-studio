use std::time::Duration;

use axum::{
    Router,
    body::{Body, to_bytes},
    extract::{Request, State},
    http::{Method, StatusCode, header::CONTENT_TYPE},
    response::Response,
    routing::{get, post},
};

use super::{ApiError, State as AppState, forward_multipart};
use crate::{domain::model::Service, infrastructure::compose::TTS_HTTP};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/tts/synthesize", post(synthesize))
        .route("/api/tts/cloud/synthesize", post(cloud))
        .route("/api/tts/cloud/voices", get(cloud).post(cloud))
        .route("/api/tts/cloud/voices/{id}", get(cloud).delete(cloud))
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

async fn cloud(State(state): State<AppState>, request: Request) -> Result<Response, ApiError> {
    let (parts, body) = request.into_parts();
    let path = parts.uri.path().trim_start_matches("/api/tts/cloud");
    let origin = state.tts_cloud.origin;
    let mut url = format!("{origin}{path}");
    if let Some(query) = parts.uri.query() {
        url.push('?');
        url.push_str(query);
    }
    let mut upstream = state
        .http
        .request(parts.method.clone(), url)
        .bearer_auth(&state.internal_token)
        .timeout(Duration::from_secs(600));
    if parts.method == Method::POST {
        let limit = if path == "/voices" {
            12 * 1024 * 1024
        } else {
            256 * 1024
        };
        let body = to_bytes(body, limit).await.map_err(|_| {
            ApiError(
                StatusCode::PAYLOAD_TOO_LARGE,
                "入力のサイズが上限を超えています。",
            )
        })?;
        upstream = upstream.header(CONTENT_TYPE, "application/json").body(body);
    }
    state
        .tts_cloud
        .ensure(&state.http, &state.internal_token)
        .await
        .map_err(|_| {
            ApiError(
                StatusCode::SERVICE_UNAVAILABLE,
                "TTS クラウドを起動できません。docker compose build tts-cloud を実行してください。",
            )
        })?;
    let response = upstream.send().await.map_err(|_| {
        ApiError(
            StatusCode::BAD_GATEWAY,
            "TTS クラウドに接続できませんでした。",
        )
    })?;
    let status = response.status();
    let content_type = response.headers().get(CONTENT_TYPE).cloned();
    let mut result = Response::new(Body::from_stream(response.bytes_stream()));
    *result.status_mut() = status;
    result.headers_mut().insert(
        axum::http::header::CACHE_CONTROL,
        "no-store".parse().expect("static header"),
    );
    if let Some(content_type) = content_type {
        result.headers_mut().insert(CONTENT_TYPE, content_type);
    }
    Ok(result)
}
