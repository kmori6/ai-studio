use std::time::Duration;

use axum::extract::ws::{Message, WebSocket};
use futures_util::{SinkExt, StreamExt};
use serde_json::json;
use tokio_tungstenite::{
    connect_async,
    tungstenite::{Message as Upstream, client::IntoClientRequest},
};

use super::{ApiError, NETWORK_FAILURE};

pub async fn finish(mut browser: WebSocket, result: Result<(), ApiError>) {
    if let Err(error) = result {
        let _ = browser
            .send(Message::Text(
                json!({"type": "error", "message": error.1})
                    .to_string()
                    .into(),
            ))
            .await;
    }
    let _ = browser.close().await;
}

pub async fn relay(browser: &mut WebSocket, url: &str, token: &str) -> Result<(), ApiError> {
    let mut request = url.into_client_request().map_err(|_| NETWORK_FAILURE)?;
    request.headers_mut().insert(
        "authorization",
        format!("Bearer {token}")
            .parse()
            .map_err(|_| NETWORK_FAILURE)?,
    );
    let (mut upstream, _) = tokio::time::timeout(Duration::from_secs(5), connect_async(request))
        .await
        .map_err(|_| NETWORK_FAILURE)?
        .map_err(|_| NETWORK_FAILURE)?;
    loop {
        tokio::select! {
            message = browser.recv() => match message {
                Some(Ok(Message::Text(data))) => upstream.send(Upstream::Text(data.as_str().into())).await.map_err(|_| NETWORK_FAILURE)?,
                Some(Ok(Message::Binary(data))) => upstream.send(Upstream::Binary(data)).await.map_err(|_| NETWORK_FAILURE)?,
                Some(Ok(Message::Ping(_) | Message::Pong(_))) => {},
                _ => {
                    let _ = upstream.close(None).await;
                    return Ok(());
                },
            },
            message = upstream.next() => {
                let outgoing = match message {
                    Some(Ok(Upstream::Text(data))) => Message::Text(data.as_str().into()),
                    Some(Ok(Upstream::Binary(data))) => Message::Binary(data),
                    Some(Ok(Upstream::Ping(_))) => {
                        upstream.flush().await.map_err(|_| NETWORK_FAILURE)?;
                        continue;
                    },
                    Some(Ok(Upstream::Close(_))) | None => return Ok(()),
                    Some(Err(_)) => return Err(NETWORK_FAILURE),
                    _ => continue,
                };
                if browser.send(outgoing).await.is_err() {
                    return Ok(());
                }
            }
        }
    }
}
