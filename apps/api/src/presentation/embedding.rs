use axum::{
    Router,
    extract::{Request, State},
    response::Response,
    routing::post,
};

use super::{ApiError, State as AppState, forward_multipart};
use crate::{domain::model::Service, infrastructure::compose::EMBEDDING_HTTP};

pub fn router() -> Router<AppState> {
    Router::new().route("/api/embedding/encode", post(encode))
}

async fn encode(State(state): State<AppState>, request: Request) -> Result<Response, ApiError> {
    forward_multipart(
        state,
        request,
        Service::Embedding,
        format!("{EMBEDDING_HTTP}/encode"),
        65 * 1024 * 1024,
        "添付ファイルは合計 64 MB 以下にしてください。",
    )
    .await
}
