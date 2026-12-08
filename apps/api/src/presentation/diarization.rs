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
    infrastructure::compose::{DIARIZATION_HTTP, DIARIZATION_WS},
};

const SERVICE: Service = Service::Diarization;

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/diarization/analyze", post(analyze))
        .route("/api/diarization/stream", get(stream))
}

async fn analyze(State(state): State<AppState>, request: Request) -> Result<Response, ApiError> {
    forward_multipart(
        state,
        request,
        SERVICE,
        format!("{DIARIZATION_HTTP}/analyze"),
        33 * 1024 * 1024,
        "32 MB 以下の音声ファイルを選んでください。",
    )
    .await
}

#[derive(Clone, Copy, Default, Deserialize)]
#[serde(rename_all = "snake_case")]
enum Latency {
    #[default]
    Low,
    VeryLow,
    UltraLow,
}

#[derive(Deserialize)]
struct Options {
    #[serde(default)]
    latency: Latency,
}

async fn stream(
    State(state): State<AppState>,
    Query(options): Query<Options>,
    ws: WebSocketUpgrade,
) -> Response {
    let latency = match options.latency {
        Latency::Low => "low_latency",
        Latency::VeryLow => "very_low_latency",
        Latency::UltraLow => "ultra_low_latency",
    };
    ws.max_frame_size(8192)
        .max_message_size(8192)
        .on_upgrade(move |mut browser| async move {
            let result = async {
                let _lease = tokio::select! {
                    ready = state.studio.session(SERVICE, None) => ready?,
                    _ = browser.recv() => return Ok(()),
                };
                socket::relay(
                    &mut browser,
                    &format!("{DIARIZATION_WS}/stream?latency={latency}"),
                    &state.internal_token,
                )
                .await
            }
            .await;
            socket::finish(browser, result).await;
        })
}
