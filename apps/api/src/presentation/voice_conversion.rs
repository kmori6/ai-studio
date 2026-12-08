use axum::{
    Router,
    extract::{Query, Request, State, ws::WebSocketUpgrade},
    response::Response,
    routing::{get, post},
};
use serde::Deserialize;

use super::{ApiError, State as AppState, forward_multipart, socket};
use crate::{
    domain::model::Service,
    infrastructure::compose::{VC_HTTP, VC_WS},
};

const SERVICE: Service = Service::VoiceConversion;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/voice-conversion/convert", post(convert))
        .route("/api/voice-conversion/stream", get(stream))
}

async fn convert(State(state): State<AppState>, request: Request) -> Result<Response, ApiError> {
    forward_multipart(
        state,
        request,
        SERVICE,
        format!("{VC_HTTP}/convert"),
        3 * 1024 * 1024,
        "入力音声は60秒、参照音声は10秒以内にしてください。",
    )
    .await
}

#[derive(Clone, Copy, Default, Deserialize)]
#[serde(rename_all = "snake_case")]
enum Preset {
    #[default]
    LowLatency,
    Quality,
}

#[derive(Deserialize)]
struct Options {
    #[serde(default)]
    preset: Preset,
}

async fn stream(
    State(state): State<AppState>,
    Query(options): Query<Options>,
    ws: WebSocketUpgrade,
) -> Response {
    let preset = match options.preset {
        Preset::LowLatency => "low_latency",
        Preset::Quality => "quality",
    };
    ws.max_frame_size(384 * 1024)
        .max_message_size(384 * 1024)
        .on_upgrade(move |mut browser| async move {
            let result = async {
                let _lease = tokio::select! {
                    ready = state.studio.session(SERVICE, None) => ready?,
                    _ = browser.recv() => return Ok(()),
                };
                socket::relay(
                    &mut browser,
                    &format!("{VC_WS}/stream?preset={preset}"),
                    &state.internal_token,
                )
                .await
            }
            .await;
            socket::finish(browser, result).await;
        })
}
