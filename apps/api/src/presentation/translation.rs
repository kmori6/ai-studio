use axum::{
    Router,
    extract::{Request, State},
    response::Response,
    routing::post,
};

use super::{ApiError, State as AppState, forward_multipart};
use crate::{
    domain::model::Service,
    infrastructure::compose::{TEXT_TRANSLATION_HTTP, TRANSLATION_HTTP},
};

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/api/translation/local/translate", post(translate))
        .route("/api/translation/local/text", post(translate_text))
}

async fn translate(State(state): State<AppState>, request: Request) -> Result<Response, ApiError> {
    forward_multipart(
        state,
        request,
        Service::Translation,
        format!("{TRANSLATION_HTTP}/translate"),
        11 * 1024 * 1024,
        "5 分以内の音声ファイルを選んでください。",
    )
    .await
}

async fn translate_text(
    State(state): State<AppState>,
    request: Request,
) -> Result<Response, ApiError> {
    forward_multipart(
        state,
        request,
        Service::TextTranslation,
        format!("{TEXT_TRANSLATION_HTTP}/translate"),
        32 * 1024,
        "翻訳するテキストと翻訳先を確認してください。",
    )
    .await
}
