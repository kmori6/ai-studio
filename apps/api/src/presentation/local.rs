use axum::{
    extract::Request,
    http::{
        StatusCode,
        header::{HOST, ORIGIN},
        uri::Authority,
    },
    middleware::Next,
    response::{IntoResponse, Response},
};

use super::ApiError;

pub async fn only_local(request: Request, next: Next) -> Response {
    let headers = request.headers();
    let host = headers
        .get(HOST)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.parse::<Authority>().ok());
    let allowed = host.is_some_and(|host| {
        matches!(host.host(), "localhost" | "127.0.0.1")
            && headers
                .get("sec-fetch-site")
                .is_none_or(|value| value == "same-origin" || value == "none")
            && headers
                .get(ORIGIN)
                .is_none_or(|value| value == format!("http://{host}").as_str())
    });
    if allowed {
        next.run(request).await
    } else {
        ApiError(
            StatusCode::FORBIDDEN,
            "AI Studio はローカルの画面から操作してください。",
        )
        .into_response()
    }
}
