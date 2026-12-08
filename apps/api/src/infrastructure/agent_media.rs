use std::{os::unix::fs::MetadataExt, path::Path, process::Stdio, time::Duration};

use anyhow::{Context, Result, ensure};
use base64::{Engine, engine::general_purpose::STANDARD};
use futures_util::SinkExt;
use serde_json::{Value, json};
use tokio::{net::TcpStream, process::Command, time::timeout};
use tokio_tungstenite::{
    MaybeTlsStream, WebSocketStream, connect_async,
    tungstenite::{Message, client::IntoClientRequest, http::HeaderValue},
};
use uuid::Uuid;

const MAX_ARTIFACT: usize = 5 * 1024 * 1024;

pub struct Artifact {
    pub name: String,
    pub mime: &'static str,
    pub bytes: Vec<u8>,
}

fn artifact(name: &str, bytes: Vec<u8>) -> Result<Artifact> {
    ensure!(bytes.len() <= MAX_ARTIFACT, "ファイルが大きすぎます。");
    let mime = if name.ends_with(".wav") {
        ensure!(
            bytes.starts_with(b"RIFF") && bytes.get(8..12) == Some(b"WAVE"),
            "WAV を作成してください。"
        );
        "audio/wav"
    } else {
        ensure!(
            bytes.starts_with(b"\x89PNG\r\n\x1a\n"),
            "PNG を作成してください。"
        );
        "image/png"
    };
    Ok(Artifact {
        name: name.to_owned(),
        mime,
        bytes,
    })
}

pub async fn run_python(name: &str, source: &str) -> Result<Artifact> {
    ensure!(
        name.len() <= 75
            && !name.starts_with('.')
            && name
                .bytes()
                .all(|byte| byte.is_ascii_alphanumeric() || matches!(byte, b'.' | b'-' | b'_'))
            && (name.ends_with(".wav") || name.ends_with(".png")),
        "英数字のファイル名で WAV または PNG を指定してください。"
    );
    ensure!(
        !source.trim().is_empty() && source.len() <= 12_000,
        "Python のコードが長すぎます。"
    );

    let directory = tempfile::tempdir()?;
    let path = directory.path().join(name);
    tokio::fs::File::create(&path).await?;
    let meta = tokio::fs::metadata(&path).await?;
    let owner = format!("{}:{}", meta.uid(), meta.gid());
    let mount = format!("type=bind,source={},target=/mnt/{name}", path.display());
    let container = format!("ai-studio-agent-{}", Uuid::new_v4().simple());
    let status = timeout(
        Duration::from_secs(25),
        Command::new("docker")
            .args([
                "run",
                "--rm",
                "--name",
                &container,
                "--network",
                "none",
                "--read-only",
                "--cap-drop",
                "ALL",
                "--security-opt",
                "no-new-privileges",
                "--memory",
                "128m",
                "--cpus",
                "0.5",
                "--pids-limit",
                "24",
                "--ulimit",
                "fsize=5242880:5242880",
                "--log-driver",
                "none",
                "--mount",
                &mount,
                "--user",
                &owner,
                "--workdir",
                "/mnt",
                "python:3.12-slim",
                "python",
                "-I",
                "-B",
                "-c",
                source,
            ])
            .env_remove("OPENAI_API_KEY")
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .kill_on_drop(true)
            .status(),
    )
    .await;
    if status.is_err() {
        let _ = timeout(
            Duration::from_secs(5),
            Command::new("docker")
                .args(["rm", "-f", &container])
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .kill_on_drop(true)
                .status(),
        )
        .await;
    }
    ensure!(
        status.is_ok_and(|result| result.is_ok_and(|status| status.success())),
        "素材を作成できませんでした。コードと Docker の状態を確認してください。"
    );
    read_artifact(name, &path).await
}

async fn read_artifact(name: &str, path: &Path) -> Result<Artifact> {
    ensure!(
        tokio::fs::metadata(path).await?.len() <= MAX_ARTIFACT as u64,
        "ファイルが大きすぎます。"
    );
    artifact(name, tokio::fs::read(path).await?)
}

pub async fn generate_image(http: &reqwest::Client, key: &str, prompt: &str) -> Result<Artifact> {
    ensure!(
        !prompt.trim().is_empty() && prompt.len() <= 12_000,
        "画像の説明を入力してください。"
    );
    let mut response = http
        .post("https://api.openai.com/v1/images/generations")
        .bearer_auth(key)
        .timeout(Duration::from_secs(110))
        .json(&json!({
            "model": "gpt-image-2.6-sunburst", "prompt": prompt,
            "size": "1024x1024", "quality": "medium", "output_format": "png"
        }))
        .send()
        .await
        .context("画像生成サービスに接続できませんでした。")?;
    ensure!(
        response.status().is_success(),
        "画像生成に失敗しました（HTTP {}）。",
        response.status()
    );
    let mut body = Vec::new();
    while let Some(chunk) = response.chunk().await? {
        ensure!(
            body.len() + chunk.len() <= MAX_ARTIFACT * 2,
            "画像が大きすぎます。"
        );
        body.extend_from_slice(&chunk);
    }
    let value: Value = serde_json::from_slice(&body)?;
    let encoded = value["data"][0]["b64_json"]
        .as_str()
        .context("画像データを取得できませんでした。")?;
    artifact("generated.png", STANDARD.decode(encoded)?)
}

pub type TranscriptionSocket = WebSocketStream<MaybeTlsStream<TcpStream>>;

pub async fn open_transcription(key: &str) -> Result<TranscriptionSocket> {
    let mut request =
        "wss://api.openai.com/v1/realtime?intent=transcription".into_client_request()?;
    request.headers_mut().insert(
        "authorization",
        HeaderValue::from_str(&format!("Bearer {key}"))?,
    );
    let (mut socket, _) = timeout(Duration::from_secs(12), connect_async(request)).await??;
    socket
        .send(Message::Text(
            json!({
                "type": "session.update",
                "session": {"type":"transcription", "audio":{"input":{
                    "format":{"type":"audio/pcm","rate":24000},
                    "transcription":{"model":"gpt-live-transcribe"},
                    "turn_detection":null
                }}}
            })
            .to_string()
            .into(),
        ))
        .await?;
    Ok(socket)
}
