mod agent;
mod asr;
mod cloud;
mod diarization;
mod embedding;
mod full_duplex;
mod image_generation;
mod llm;
mod local;
mod music_generation;
mod ocr;
mod socket;
mod speech_enhancement;
mod speech_separation;
mod translation;
mod tts;
mod vad;
mod vap;
mod video_generation;
mod voice_conversion;

use std::{sync::Arc, time::Duration};

use axum::{
    Json, Router,
    body::{Body, Bytes, to_bytes},
    extract::{Path, Request, State as AxumState},
    http::{
        HeaderValue, StatusCode,
        header::{CACHE_CONTROL, CONTENT_TYPE, HeaderName},
    },
    middleware,
    response::{IntoResponse, Response},
    routing::{delete, get, post},
};
use serde_json::json;

use crate::{
    application::{Studio, StudioError},
    domain::model::Service,
    infrastructure::compose::OnDemandCompose,
};

#[derive(Clone)]
pub struct State {
    pub studio: Arc<Studio>,
    pub agent: crate::infrastructure::agent::Agent,
    pub asr_http: &'static str,
    pub asr_ws: &'static str,
    pub decision_http: &'static str,
    pub asr_cloud: Arc<OnDemandCompose>,
    pub tts_cloud: Arc<OnDemandCompose>,
    pub translation_cloud: Arc<OnDemandCompose>,
    pub decision_cloud: Arc<OnDemandCompose>,
    pub full_duplex_cloud: Arc<OnDemandCompose>,
    pub llm_cloud: Arc<OnDemandCompose>,
    pub image_cloud: Arc<OnDemandCompose>,
    pub video_cloud: Arc<OnDemandCompose>,
    pub music_cloud: Arc<OnDemandCompose>,
    pub vad: Arc<OnDemandCompose>,
    pub vap: Arc<OnDemandCompose>,
    pub internal_token: String,
    pub http: reqwest::Client,
}

pub fn router(state: State, tailscale_origin: Option<String>) -> Router {
    Router::new()
        .merge(agent::router())
        .merge(asr::router())
        .merge(cloud::router())
        .merge(diarization::router())
        .merge(embedding::router())
        .merge(speech_enhancement::router())
        .merge(speech_separation::router())
        .merge(full_duplex::router())
        .merge(image_generation::router())
        .merge(llm::router())
        .merge(tts::router())
        .merge(voice_conversion::router())
        .merge(ocr::router())
        .merge(translation::router())
        .merge(vad::router())
        .merge(vap::router())
        .merge(video_generation::router())
        .merge(music_generation::router())
        .route("/api/decide", post(decide))
        .route(
            "/api/{service}/runtime",
            get(runtime_state).post(start).delete(stop),
        )
        .route("/api/models", get(models))
        .route(
            "/api/models/{service}",
            get(model_status).post(download_model).delete(delete_model),
        )
        .route("/api/models/{service}/download", delete(cancel_download))
        .layer(middleware::from_fn_with_state(
            tailscale_origin,
            local::allow_studio_origin,
        ))
        .with_state(state)
}

fn service(slug: &str) -> Result<Service, ApiError> {
    Service::from_slug(slug).ok_or(ApiError(
        StatusCode::NOT_FOUND,
        "指定のサービスが見つかりません。",
    ))
}

async fn runtime_state(
    AxumState(state): AxumState<State>,
    Path(slug): Path<String>,
) -> Result<impl IntoResponse, ApiError> {
    Ok(Json(state.studio.status(service(&slug)?).await))
}

async fn start(
    AxumState(state): AxumState<State>,
    Path(slug): Path<String>,
) -> Result<StatusCode, ApiError> {
    let _lease = state.studio.session(service(&slug)?, None).await?;
    Ok(StatusCode::NO_CONTENT)
}

async fn stop(
    AxumState(state): AxumState<State>,
    Path(slug): Path<String>,
) -> Result<StatusCode, ApiError> {
    state.studio.stop(service(&slug)?).await?;
    Ok(StatusCode::NO_CONTENT)
}

async fn models(AxumState(state): AxumState<State>) -> Result<impl IntoResponse, ApiError> {
    let models = futures_util::future::try_join_all(
        Service::ALL
            .into_iter()
            .map(|service| state.studio.model_state(service)),
    )
    .await?;
    Ok(Json(models))
}

async fn model_status(
    AxumState(state): AxumState<State>,
    Path(slug): Path<String>,
) -> Result<impl IntoResponse, ApiError> {
    Ok(Json(state.studio.model_state(service(&slug)?).await?))
}

async fn download_model(
    AxumState(state): AxumState<State>,
    Path(slug): Path<String>,
) -> Result<Response, ApiError> {
    match state.studio.download(service(&slug)?).await {
        Err(StudioError::DownloadCancelled) => Ok((
            StatusCode::CONFLICT,
            Json(json!({
                "code": "download_cancelled",
                "detail": "ダウンロードをキャンセルしました。"
            })),
        )
            .into_response()),
        Err(error) => Err(error.into()),
        Ok(()) => Ok(StatusCode::NO_CONTENT.into_response()),
    }
}

async fn cancel_download(
    AxumState(state): AxumState<State>,
    Path(slug): Path<String>,
) -> Result<StatusCode, ApiError> {
    if state.studio.cancel_download(service(&slug)?).await? {
        Ok(StatusCode::NO_CONTENT)
    } else {
        Err(ApiError(
            StatusCode::CONFLICT,
            "ダウンロードはすでに終了しています。",
        ))
    }
}

async fn delete_model(
    AxumState(state): AxumState<State>,
    Path(slug): Path<String>,
) -> Result<StatusCode, ApiError> {
    state.studio.delete(service(&slug)?).await?;
    Ok(StatusCode::NO_CONTENT)
}

async fn decide(
    AxumState(state): AxumState<State>,
    request: Request,
) -> Result<Response, ApiError> {
    let url = format!("{}/decide", state.decision_http);
    forward_multipart(
        state,
        request,
        Service::Decision,
        url,
        21 * 1024 * 1024,
        "素材と質問を確認してください。ファイルは20 MBまでです。",
    )
    .await
}

const NETWORK_FAILURE: ApiError = ApiError(
    StatusCode::BAD_GATEWAY,
    "ローカル推論サーバーとの通信が途切れました。",
);

async fn forward_multipart(
    state: State,
    request: Request,
    service: Service,
    url: String,
    limit: usize,
    input_error: &'static str,
) -> Result<Response, ApiError> {
    forward_multipart_with_timeout(
        state,
        request,
        service,
        url,
        limit,
        input_error,
        Duration::from_secs(120),
    )
    .await
}

async fn forward_multipart_with_timeout(
    state: State,
    request: Request,
    service: Service,
    url: String,
    limit: usize,
    input_error: &'static str,
    timeout: Duration,
) -> Result<Response, ApiError> {
    let (content_type, body) = multipart_body(request, limit, input_error).await?;
    tokio::spawn(async move {
        let _lease = state.studio.session(service, None).await?;
        send_multipart_with_timeout(&state, &url, content_type, body, timeout).await
    })
    .await
    .map_err(|_| NETWORK_FAILURE)?
}

async fn multipart_body(
    request: Request,
    limit: usize,
    input_error: &'static str,
) -> Result<(HeaderValue, Bytes), ApiError> {
    let content_type = request
        .headers()
        .get(CONTENT_TYPE)
        .filter(|value| {
            value
                .to_str()
                .is_ok_and(|value| value.starts_with("multipart/form-data;"))
        })
        .cloned()
        .ok_or(ApiError(StatusCode::UNSUPPORTED_MEDIA_TYPE, input_error))?;
    let body = to_bytes(request.into_body(), limit)
        .await
        .map_err(|_| ApiError(StatusCode::BAD_REQUEST, input_error))?;
    Ok((content_type, body))
}

async fn send_multipart(
    state: &State,
    url: &str,
    content_type: HeaderValue,
    body: Bytes,
) -> Result<Response, ApiError> {
    send_multipart_with_timeout(state, url, content_type, body, Duration::from_secs(120)).await
}

async fn send_multipart_with_timeout(
    state: &State,
    url: &str,
    content_type: HeaderValue,
    body: Bytes,
    timeout: Duration,
) -> Result<Response, ApiError> {
    let response = state
        .http
        .post(url)
        .bearer_auth(&state.internal_token)
        .header(CONTENT_TYPE, content_type)
        .timeout(timeout)
        .body(body)
        .send()
        .await
        .map_err(|_| NETWORK_FAILURE)?;
    let status = response.status();
    let headers: Vec<_> = [
        CONTENT_TYPE,
        CACHE_CONTROL,
        HeaderName::from_static("x-irodori-seed"),
        HeaderName::from_static("x-image-seed"),
        HeaderName::from_static("x-video-seed"),
        HeaderName::from_static("x-music-seed"),
    ]
    .into_iter()
    .filter_map(|name| {
        response
            .headers()
            .get(&name)
            .map(|value| (name, value.clone()))
    })
    .collect();
    let body = response.bytes().await.map_err(|_| NETWORK_FAILURE)?;
    let mut outgoing = Response::new(Body::from(body));
    *outgoing.status_mut() = status;
    outgoing.headers_mut().extend(headers);
    Ok(outgoing)
}

pub struct ApiError(pub StatusCode, pub &'static str);

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        (self.0, Json(json!({ "detail": self.1 }))).into_response()
    }
}

impl From<StudioError> for ApiError {
    fn from(error: StudioError) -> Self {
        match error {
            StudioError::Busy => Self(
                StatusCode::CONFLICT,
                "別の処理が実行中です。終了後にもう一度お試しください。",
            ),
            StudioError::InUse => Self(
                StatusCode::CONFLICT,
                "GPU を解放してからモデルを操作してください。",
            ),
            StudioError::DownloadCancelled => Self(
                StatusCode::CONFLICT,
                "モデルのダウンロードをキャンセルしました。",
            ),
            StudioError::Storage(error) => {
                eprintln!("Model storage: {error:#}");
                Self(
                    StatusCode::SERVICE_UNAVAILABLE,
                    "モデルファイルを処理できませんでした。通信と保存先を確認してください。",
                )
            }
            StudioError::Runtime(error) => {
                eprintln!("Inference runtime: {error:#}");
                Self(
                    StatusCode::SERVICE_UNAVAILABLE,
                    "推論コンテナを操作できませんでした。Docker の状態と API のログを確認してください。",
                )
            }
        }
    }
}
