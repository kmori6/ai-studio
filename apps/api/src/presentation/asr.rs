use super::{ApiError, State as AppState, forward_multipart, socket};
use crate::domain::{asr::AsrProfile, model::Service};
use axum::{
    Router,
    extract::{Query, Request, State, ws::WebSocketUpgrade},
    http::StatusCode,
    response::Response,
    routing::{get, post},
};
use serde::Deserialize;

const MAX_AUDIO_REQUEST: usize = 11 * 1024 * 1024;

#[derive(Deserialize)]
struct StreamQuery {
    right_context: u8,
    endpointing: bool,
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/asr/transcribe", post(transcribe))
        .route("/api/asr/stream", get(stream))
}

async fn transcribe(State(state): State<AppState>, request: Request) -> Result<Response, ApiError> {
    let url = format!("{}/v1/audio/transcriptions", state.asr_http);
    forward_multipart(
        state,
        request,
        Service::Asr,
        url,
        MAX_AUDIO_REQUEST,
        "音声データを読み込めませんでした。5 分以内の音声でお試しください。",
    )
    .await
}

async fn stream(
    State(state): State<AppState>,
    Query(settings): Query<StreamQuery>,
    ws: WebSocketUpgrade,
) -> Result<Response, ApiError> {
    let profile = AsrProfile::new(settings.right_context, settings.endpointing).ok_or(ApiError(
        StatusCode::UNPROCESSABLE_ENTITY,
        "チャンク長の設定を確認してください。",
    ))?;
    Ok(ws
        .max_frame_size(65_536)
        .max_message_size(65_536)
        .on_upgrade(move |mut browser| async move {
            let result = async {
                let _lease = state.studio.session(Service::Asr, Some(profile)).await?;
                let url = format!("{}/v1/audio/transcriptions/realtime", state.asr_ws);
                socket::relay(&mut browser, &url, &state.internal_token).await
            }
            .await;
            socket::finish(browser, result).await;
        }))
}
