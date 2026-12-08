use axum::{
    extract::{Request, State},
    http::{
        StatusCode,
        header::{HOST, ORIGIN},
        uri::Authority,
    },
    middleware::Next,
    response::{IntoResponse, Response},
};

use super::ApiError;

pub async fn allow_studio_origin(
    State(tailscale_origin): State<Option<String>>,
    request: Request,
    next: Next,
) -> Response {
    let headers = request.headers();
    let host = headers
        .get(HOST)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.parse::<Authority>().ok());
    let allowed = host.is_some_and(|host| {
        let local = matches!(host.host(), "localhost" | "127.0.0.1");
        let scheme = if local { "http" } else { "https" };
        let origin = format!("{scheme}://{host}");

        (local || tailscale_origin.as_deref() == Some(origin.as_str()))
            && headers
                .get("sec-fetch-site")
                .is_none_or(|value| value == "same-origin" || value == "none")
            && headers
                .get(ORIGIN)
                .is_none_or(|value| value == origin.as_str())
    });
    if allowed {
        next.run(request).await
    } else {
        ApiError(
            StatusCode::FORBIDDEN,
            "この接続元は AI Studio で許可されていません。",
        )
        .into_response()
    }
}
