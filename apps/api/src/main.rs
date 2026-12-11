mod application;
mod domain;
mod infrastructure;
mod presentation;

use anyhow::Result;
use application::{ManagedService, Studio};
use domain::model::{
    ACE_STEP, EMBEDDING_GEMMA, HARU, IRODORI, MEANVC2, MING_IMAGE, Model, NEMOTRON,
    NEMOTRON_DIARIZATION, PADDLE_OCR, QWEN, SMAUG_DECISIONS, SPEECH_ENHANCEMENT, SPEECH_SEPARATION,
    SPEECH_TRANSLATION, Service, TEXT_TRANSLATION, WAN_VIDEO,
};
use infrastructure::{
    compose::{
        ASR_HTTP, ASR_WS, Compose, DECISION_HTTP, FULL_DUPLEX_CLOUD_HTTP, IMAGE_CLOUD_HTTP,
        LLM_CLOUD_HTTP, MUSIC_CLOUD_HTTP, OnDemandCompose, VAD_HTTP, VAP_HTTP, VIDEO_CLOUD_HTTP,
    },
    model_store::ModelFolder,
};
use presentation::State;
use std::{
    path::{Path, PathBuf},
    sync::Arc,
    time::Duration,
};

#[tokio::main]
async fn main() -> Result<()> {
    let root = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../..")
        .canonicalize()?;
    let token = uuid::Uuid::new_v4().simple().to_string();
    let http = reqwest::Client::builder()
        .no_proxy()
        .redirect(reqwest::redirect::Policy::none())
        .build()?;
    let downloads = reqwest::Client::builder()
        .https_only(true)
        .connect_timeout(Duration::from_secs(15))
        .read_timeout(Duration::from_secs(45))
        .build()?;
    let managed = |service: Service, model: &'static Model, env: &str, default: &str| {
        let model_dir =
            root.join(std::env::var_os(env).map_or_else(|| PathBuf::from(default), PathBuf::from));
        (
            service,
            ManagedService {
                model,
                runtime: Box::new(Compose {
                    service,
                    root: root.clone(),
                    model_dir: model_dir.clone(),
                    http: http.clone(),
                    token: token.clone(),
                }),
                files: Box::new(ModelFolder::new(model_dir, model, downloads.clone())),
            },
        )
    };
    let studio = Arc::new(Studio::new([
        managed(
            Service::Asr,
            &NEMOTRON,
            "STUDIO_MODEL_DIR",
            "apps/asr/models",
        ),
        managed(
            Service::Tts,
            &IRODORI,
            "STUDIO_TTS_MODEL_DIR",
            "apps/tts/models",
        ),
        managed(
            Service::VoiceConversion,
            &MEANVC2,
            "STUDIO_VC_MODEL_DIR",
            "apps/vc/models",
        ),
        managed(
            Service::Translation,
            &SPEECH_TRANSLATION,
            "STUDIO_TRANSLATION_MODEL_DIR",
            "apps/translation/models",
        ),
        managed(
            Service::TextTranslation,
            &TEXT_TRANSLATION,
            "STUDIO_TEXT_TRANSLATION_MODEL_DIR",
            "apps/translation/models",
        ),
        managed(
            Service::Decision,
            &SMAUG_DECISIONS,
            "STUDIO_DECISION_MODEL_DIR",
            "apps/decision/models",
        ),
        managed(
            Service::FullDuplex,
            &HARU,
            "STUDIO_FULL_DUPLEX_MODEL_DIR",
            "apps/full-duplex/models",
        ),
        managed(
            Service::Llm,
            &QWEN,
            "STUDIO_LLM_MODEL_DIR",
            "apps/llm/models",
        ),
        managed(
            Service::Ocr,
            &PADDLE_OCR,
            "STUDIO_OCR_MODEL_DIR",
            "apps/ocr/models",
        ),
        managed(
            Service::ImageGeneration,
            &MING_IMAGE,
            "STUDIO_IMAGE_MODEL_DIR",
            "apps/image/models",
        ),
        managed(
            Service::VideoGeneration,
            &WAN_VIDEO,
            "STUDIO_VIDEO_MODEL_DIR",
            "apps/video/models",
        ),
        managed(
            Service::MusicGeneration,
            &ACE_STEP,
            "STUDIO_MUSIC_MODEL_DIR",
            "apps/music/models",
        ),
        managed(
            Service::Diarization,
            &NEMOTRON_DIARIZATION,
            "STUDIO_DIARIZATION_MODEL_DIR",
            "apps/diarization/models",
        ),
        managed(
            Service::Embedding,
            &EMBEDDING_GEMMA,
            "STUDIO_EMBEDDING_MODEL_DIR",
            "apps/embedding/models",
        ),
        managed(
            Service::SpeechEnhancement,
            &SPEECH_ENHANCEMENT,
            "STUDIO_SPEECH_ENHANCEMENT_MODEL_DIR",
            "apps/se/models",
        ),
        managed(
            Service::SpeechSeparation,
            &SPEECH_SEPARATION,
            "STUDIO_SPEECH_SEPARATION_MODEL_DIR",
            "apps/ss/models",
        ),
    ]));
    let state = State {
        studio,
        agent: infrastructure::agent::Agent::from_environment(Path::new(env!(
            "CARGO_MANIFEST_DIR"
        ))),
        asr_http: ASR_HTTP,
        asr_ws: ASR_WS,
        decision_http: DECISION_HTTP,
        asr_cloud: Arc::new(OnDemandCompose {
            root: root.clone(),
            service: "asr-cloud",
            origin: "http://127.0.0.1:8801",
            token_env: "STUDIO_ASR_TOKEN",
            startup: tokio::sync::Mutex::new(()),
        }),
        tts_cloud: Arc::new(OnDemandCompose {
            root: root.clone(),
            service: "tts-cloud",
            origin: "http://127.0.0.1:8818",
            token_env: "STUDIO_TTS_TOKEN",
            startup: tokio::sync::Mutex::new(()),
        }),
        translation_cloud: Arc::new(OnDemandCompose {
            root: root.clone(),
            service: "translation-cloud",
            origin: "http://127.0.0.1:8802",
            token_env: "STUDIO_TRANSLATION_TOKEN",
            startup: tokio::sync::Mutex::new(()),
        }),
        decision_cloud: Arc::new(OnDemandCompose {
            root: root.clone(),
            service: "decision-cloud",
            origin: "http://127.0.0.1:8803",
            token_env: "STUDIO_DECISION_TOKEN",
            startup: tokio::sync::Mutex::new(()),
        }),
        full_duplex_cloud: Arc::new(OnDemandCompose {
            root: root.clone(),
            service: "full-duplex-cloud",
            origin: FULL_DUPLEX_CLOUD_HTTP,
            token_env: "STUDIO_FULL_DUPLEX_TOKEN",
            startup: tokio::sync::Mutex::new(()),
        }),
        image_cloud: Arc::new(OnDemandCompose {
            root: root.clone(),
            service: "image-generation-cloud",
            origin: IMAGE_CLOUD_HTTP,
            token_env: "STUDIO_IMAGE_TOKEN",
            startup: tokio::sync::Mutex::new(()),
        }),
        video_cloud: Arc::new(OnDemandCompose {
            root: root.clone(),
            service: "video-generation-cloud",
            origin: VIDEO_CLOUD_HTTP,
            token_env: "STUDIO_VIDEO_TOKEN",
            startup: tokio::sync::Mutex::new(()),
        }),
        music_cloud: Arc::new(OnDemandCompose {
            root: root.clone(),
            service: "music-generation-cloud",
            origin: MUSIC_CLOUD_HTTP,
            token_env: "STUDIO_MUSIC_TOKEN",
            startup: tokio::sync::Mutex::new(()),
        }),
        llm_cloud: Arc::new(OnDemandCompose {
            root: root.clone(),
            service: "llm-cloud",
            origin: LLM_CLOUD_HTTP,
            token_env: "STUDIO_LLM_TOKEN",
            startup: tokio::sync::Mutex::new(()),
        }),
        vad: Arc::new(OnDemandCompose {
            root: root.clone(),
            service: "vad",
            origin: VAD_HTTP,
            token_env: "STUDIO_VAD_TOKEN",
            startup: tokio::sync::Mutex::new(()),
        }),
        vap: Arc::new(OnDemandCompose {
            root,
            service: "vap",
            origin: VAP_HTTP,
            token_env: "STUDIO_VAP_TOKEN",
            startup: tokio::sync::Mutex::new(()),
        }),
        internal_token: token,
        http,
    };
    let app = presentation::router(state, std::env::var("STUDIO_TAILSCALE_ORIGIN").ok());
    let listener = tokio::net::TcpListener::bind("127.0.0.1:8790").await?;
    eprintln!(
        "AI Studio API listening at http://{}",
        listener.local_addr()?
    );
    axum::serve(listener, app).await?;
    Ok(())
}
