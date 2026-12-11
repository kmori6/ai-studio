use std::{
    path::{Path, PathBuf},
    time::Duration,
};

use anyhow::{Context, Result, ensure};
use async_trait::async_trait;
use reqwest::Client;
use serde::Deserialize;
use tokio::{process::Command, sync::Mutex, time};

use crate::{
    application::InferenceService,
    domain::{
        asr::AsrProfile,
        model::{
            ACE_STEP, EMBEDDING_GEMMA, HARU, IRODORI, MEANVC2, MING_IMAGE, NEMOTRON,
            NEMOTRON_DIARIZATION, PADDLE_OCR, QWEN, QWEN_MMPROJ, SMAUG_DECISIONS,
            SPEECH_ENHANCEMENT, SPEECH_SEPARATION, SPEECH_TRANSLATION, Service, TEXT_TRANSLATION,
            WAN_VIDEO,
        },
    },
};

pub const ASR_HTTP: &str = "http://127.0.0.1:8791";
pub const ASR_WS: &str = "ws://127.0.0.1:8791";
pub const DECISION_HTTP: &str = "http://127.0.0.1:8792";
const FULL_DUPLEX_HTTP: &str = "http://127.0.0.1:8793";
pub const FULL_DUPLEX_WS: &str = "ws://127.0.0.1:8793/pcm";
pub const FULL_DUPLEX_CLOUD_HTTP: &str = "http://127.0.0.1:8794";
pub const LLM_HTTP: &str = "http://127.0.0.1:8795";
pub const LLM_CLOUD_HTTP: &str = "http://127.0.0.1:8796";
pub const VAD_HTTP: &str = "http://127.0.0.1:8797";
pub const VAD_WS: &str = "ws://127.0.0.1:8797";
pub const VAP_HTTP: &str = "http://127.0.0.1:8798";
pub const VAP_WS: &str = "ws://127.0.0.1:8798";
pub const OCR_HTTP: &str = "http://127.0.0.1:8806";
pub const IMAGE_HTTP: &str = "http://127.0.0.1:8812";
pub const IMAGE_CLOUD_HTTP: &str = "http://127.0.0.1:8813";
pub const VIDEO_CLOUD_HTTP: &str = "http://127.0.0.1:8814";
pub const VIDEO_HTTP: &str = "http://127.0.0.1:8815";
pub const MUSIC_HTTP: &str = "http://127.0.0.1:8816";
pub const MUSIC_CLOUD_HTTP: &str = "http://127.0.0.1:8817";
pub const DIARIZATION_HTTP: &str = "http://127.0.0.1:8807";
pub const DIARIZATION_WS: &str = "ws://127.0.0.1:8807";
pub const EMBEDDING_HTTP: &str = "http://127.0.0.1:8808";
pub const SPEECH_ENHANCEMENT_HTTP: &str = "http://127.0.0.1:8809";
pub const SPEECH_SEPARATION_HTTP: &str = "http://127.0.0.1:8811";
pub const TEXT_TRANSLATION_HTTP: &str = "http://127.0.0.1:8805";
pub const TRANSLATION_HTTP: &str = "http://127.0.0.1:8804";
pub const TTS_HTTP: &str = "http://127.0.0.1:8799";
pub const VC_HTTP: &str = "http://127.0.0.1:8810";
pub const VC_WS: &str = "ws://127.0.0.1:8810";

fn compose_command(root: &Path) -> Command {
    let mut command = Command::new("docker");
    command
        .current_dir(root)
        .args([
            "--host",
            "unix:///var/run/docker.sock",
            "compose",
            "--project-name",
            "ai-studio",
            "-f",
            "compose.yaml",
        ])
        .env_remove("DOCKER_CONTEXT")
        .kill_on_drop(true);
    command
}

pub struct OnDemandCompose {
    pub root: PathBuf,
    pub service: &'static str,
    pub origin: &'static str,
    pub token_env: &'static str,
    pub startup: Mutex<()>,
}

impl OnDemandCompose {
    pub async fn ensure(&self, http: &Client, token: &str) -> Result<()> {
        let _startup = self.startup.lock().await;
        let output = time::timeout(
            Duration::from_secs(20),
            compose_command(&self.root)
                .args(["up", "-d", "--no-build", self.service])
                .env(self.token_env, token)
                .output(),
        )
        .await??;
        // Do not include Compose diagnostics because the cloud container reads a secrets file.
        ensure!(
            output.status.success(),
            "{} container failed to start",
            self.service
        );
        time::timeout(Duration::from_secs(10), async {
            loop {
                if protected_ready(http, self.origin, "/health", token).await {
                    return;
                }
                time::sleep(Duration::from_millis(250)).await;
            }
        })
        .await?;
        Ok(())
    }
}

async fn protected_ready(http: &Client, origin: &str, path: &str, token: &str) -> bool {
    http.get(format!("{origin}{path}"))
        .bearer_auth(token)
        .timeout(Duration::from_secs(1))
        .send()
        .await
        .is_ok_and(|response| response.status().is_success())
}

pub struct Compose {
    pub service: Service,
    pub root: PathBuf,
    pub model_dir: PathBuf,
    pub token: String,
    pub http: Client,
}

#[derive(Deserialize)]
struct Readiness {
    ready: bool,
    device: String,
    capabilities: Vec<String>,
}

impl Compose {
    fn origin(&self) -> &'static str {
        match self.service {
            Service::Asr => ASR_HTTP,
            Service::Ocr => OCR_HTTP,
            Service::ImageGeneration => IMAGE_HTTP,
            Service::VideoGeneration => VIDEO_HTTP,
            Service::MusicGeneration => MUSIC_HTTP,
            Service::Diarization => DIARIZATION_HTTP,
            Service::Embedding => EMBEDDING_HTTP,
            Service::SpeechEnhancement => SPEECH_ENHANCEMENT_HTTP,
            Service::SpeechSeparation => SPEECH_SEPARATION_HTTP,
            Service::Tts => TTS_HTTP,
            Service::VoiceConversion => VC_HTTP,
            Service::Translation => TRANSLATION_HTTP,
            Service::TextTranslation => TEXT_TRANSLATION_HTTP,
            Service::Decision => DECISION_HTTP,
            Service::FullDuplex => FULL_DUPLEX_HTTP,
            Service::Llm => LLM_HTTP,
        }
    }

    async fn run(&self, args: &[&str], profile: AsrProfile, timeout: Duration) -> Result<String> {
        let mut command = compose_command(&self.root);
        command.args(args).arg(self.service.slug());
        match self.service {
            Service::Asr => command
                .env("STUDIO_MODEL_DIR", &self.model_dir)
                .env("STUDIO_ASR_MODEL_FILE", NEMOTRON.artifacts[0].filename)
                .env("STUDIO_ASR_TOKEN", &self.token)
                .env(
                    "STUDIO_ASR_RIGHT_CONTEXT",
                    profile.right_context().to_string(),
                )
                .env("STUDIO_ASR_ENDPOINTING", profile.endpointing().to_string()),
            Service::Tts => command
                .env("STUDIO_TTS_MODEL_DIR", &self.model_dir)
                .env(
                    "STUDIO_TTS_MODEL_BUNDLE",
                    IRODORI.bundle.expect("Irodori model bundle"),
                )
                .env("STUDIO_TTS_TOKEN", &self.token),
            Service::VoiceConversion => command
                .env("STUDIO_VC_MODEL_DIR", &self.model_dir)
                .env(
                    "STUDIO_VC_MODEL_BUNDLE",
                    MEANVC2.bundle.expect("MeanVC2 model bundle"),
                )
                .env("STUDIO_VC_TOKEN", &self.token),
            Service::Translation => command
                .env("STUDIO_TRANSLATION_MODEL_DIR", &self.model_dir)
                .env(
                    "STUDIO_TRANSLATION_MODEL_BUNDLE",
                    SPEECH_TRANSLATION
                        .bundle
                        .expect("Speech translation model bundle"),
                )
                .env("STUDIO_TRANSLATION_TOKEN", &self.token),
            Service::TextTranslation => command
                .env("STUDIO_TEXT_TRANSLATION_MODEL_DIR", &self.model_dir)
                .env(
                    "STUDIO_TEXT_TRANSLATION_MODEL_BUNDLE",
                    TEXT_TRANSLATION
                        .bundle
                        .expect("Text translation model bundle"),
                )
                .env("STUDIO_TRANSLATION_TOKEN", &self.token),
            Service::Ocr => command
                .env("STUDIO_OCR_MODEL_DIR", &self.model_dir)
                .env(
                    "STUDIO_OCR_MODEL_BUNDLE",
                    PADDLE_OCR.bundle.expect("OCR model bundle"),
                )
                .env("STUDIO_OCR_TOKEN", &self.token),
            Service::ImageGeneration => command
                .env("STUDIO_IMAGE_MODEL_DIR", &self.model_dir)
                .env(
                    "STUDIO_IMAGE_MODEL_BUNDLE",
                    MING_IMAGE.bundle.expect("Ming model bundle"),
                )
                .env("STUDIO_IMAGE_TOKEN", &self.token),
            Service::VideoGeneration => command
                .env("STUDIO_VIDEO_MODEL_DIR", &self.model_dir)
                .env(
                    "STUDIO_VIDEO_MODEL_BUNDLE",
                    WAN_VIDEO.bundle.expect("Wan video model bundle"),
                )
                .env("STUDIO_VIDEO_TOKEN", &self.token),
            Service::MusicGeneration => command
                .env("STUDIO_MUSIC_MODEL_DIR", &self.model_dir)
                .env(
                    "STUDIO_MUSIC_MODEL_BUNDLE",
                    ACE_STEP.bundle.expect("ACE-Step model bundle"),
                )
                .env("STUDIO_MUSIC_TOKEN", &self.token),
            Service::Diarization => command
                .env("STUDIO_DIARIZATION_MODEL_DIR", &self.model_dir)
                .env(
                    "STUDIO_DIARIZATION_MODEL_BUNDLE",
                    NEMOTRON_DIARIZATION
                        .bundle
                        .expect("Diarization model bundle"),
                )
                .env("STUDIO_DIARIZATION_TOKEN", &self.token),
            Service::Embedding => command
                .env("STUDIO_EMBEDDING_MODEL_DIR", &self.model_dir)
                .env(
                    "STUDIO_EMBEDDING_MODEL_BUNDLE",
                    EMBEDDING_GEMMA.bundle.expect("EmbeddingGemma model bundle"),
                )
                .env("STUDIO_EMBEDDING_TOKEN", &self.token),
            Service::SpeechEnhancement => command
                .env("STUDIO_SPEECH_ENHANCEMENT_MODEL_DIR", &self.model_dir)
                .env(
                    "STUDIO_SPEECH_ENHANCEMENT_MODEL_FILE",
                    SPEECH_ENHANCEMENT.artifacts[0].filename,
                )
                .env("STUDIO_SPEECH_ENHANCEMENT_TOKEN", &self.token),
            Service::SpeechSeparation => command
                .env("STUDIO_SPEECH_SEPARATION_MODEL_DIR", &self.model_dir)
                .env(
                    "STUDIO_SPEECH_SEPARATION_MODEL_BUNDLE",
                    SPEECH_SEPARATION
                        .bundle
                        .expect("Speech separation model bundle"),
                )
                .env("STUDIO_SPEECH_SEPARATION_TOKEN", &self.token),
            Service::Decision => command
                .env("STUDIO_DECISION_MODEL_DIR", &self.model_dir)
                .env(
                    "STUDIO_DECISION_MODEL_BUNDLE",
                    SMAUG_DECISIONS.bundle.expect("Decision model bundle"),
                )
                .env("STUDIO_DECISION_TOKEN", &self.token),
            Service::FullDuplex => command
                .env("STUDIO_FULL_DUPLEX_MODEL_DIR", &self.model_dir)
                .env(
                    "STUDIO_FULL_DUPLEX_MODEL_BUNDLE",
                    HARU.bundle.expect("Haru model bundle"),
                )
                .env("STUDIO_FULL_DUPLEX_TOKEN", &self.token),
            Service::Llm => command
                .env("STUDIO_LLM_MODEL_DIR", &self.model_dir)
                .env(
                    "STUDIO_LLM_MODEL_BUNDLE",
                    QWEN.bundle.expect("Qwen model bundle"),
                )
                .env("STUDIO_LLM_MODEL_FILE", QWEN.artifacts[0].filename)
                .env("STUDIO_LLM_MMPROJ_FILE", QWEN_MMPROJ)
                .env("STUDIO_LLM_TOKEN", &self.token),
        };
        let output = time::timeout(timeout, command.output())
            .await
            .context("Docker Compose timed out")??;
        ensure!(
            output.status.success(),
            "Docker Compose failed for {}: {}",
            self.service.slug(),
            String::from_utf8_lossy(&output.stderr).trim()
        );
        Ok(String::from_utf8(output.stdout)?)
    }
}

#[async_trait]
impl InferenceService for Compose {
    async fn start(&self, profile: AsrProfile) -> Result<()> {
        self.run(
            &["up", "-d", "--no-build"],
            profile,
            Duration::from_secs(30),
        )
        .await?;
        let (protected, seconds) = match self.service {
            Service::Asr => ("/v1/models", 45),
            Service::Tts
            | Service::VoiceConversion
            | Service::Decision
            | Service::Diarization
            | Service::ImageGeneration
            | Service::Embedding => ("/health", 120),
            Service::VideoGeneration | Service::MusicGeneration => ("/health", 300),
            Service::SpeechEnhancement | Service::SpeechSeparation => ("/health", 45),
            Service::FullDuplex
            | Service::Translation
            | Service::TextTranslation
            | Service::Ocr => ("/health", 180),
            Service::Llm => ("/v1/models", 180),
        };
        let wait = async {
            loop {
                if self.device().await.is_some()
                    && protected_ready(&self.http, self.origin(), protected, &self.token).await
                {
                    return;
                }
                time::sleep(Duration::from_millis(250)).await;
            }
        };
        if time::timeout(Duration::from_secs(seconds), wait)
            .await
            .is_err()
        {
            self.stop().await?;
            anyhow::bail!(
                "{} did not become ready with the configured GPU and credentials",
                self.service.slug()
            );
        }
        Ok(())
    }

    async fn stop(&self) -> Result<()> {
        self.run(&["stop"], AsrProfile::default(), Duration::from_secs(20))
            .await?;
        Ok(())
    }

    async fn running(&self) -> Result<bool> {
        let containers = self
            .run(
                &[
                    "ps",
                    "--status",
                    "running",
                    "--status",
                    "restarting",
                    "--status",
                    "paused",
                    "--quiet",
                ],
                AsrProfile::default(),
                Duration::from_secs(8),
            )
            .await?;
        Ok(!containers.trim().is_empty())
    }

    async fn device(&self) -> Option<String> {
        if self.service == Service::Llm {
            return self
                .http
                .get(format!("{LLM_HTTP}/health"))
                .timeout(Duration::from_millis(500))
                .send()
                .await
                .ok()
                .filter(|response| response.status().is_success())
                .map(|_| "CUDA / CPU 自動配置".to_owned());
        }
        let status = self
            .http
            .get(format!("{}/ready", self.origin()))
            .timeout(Duration::from_millis(500))
            .send()
            .await
            .ok()?
            .error_for_status()
            .ok()?
            .json::<Readiness>()
            .await
            .ok()?;
        (status.ready
            && status.device.starts_with("gpu:")
            && status
                .capabilities
                .iter()
                .any(|name| name == self.service.slug()))
        .then_some(status.device)
    }
}
