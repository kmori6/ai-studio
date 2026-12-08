use std::{
    path::{Path, PathBuf},
    sync::Arc,
};

use anyhow::{Context, Result};
use serde_json::Value;

use crate::application::agent::{INSTRUCTIONS, tools};

use super::{
    agent_media::{self, Artifact},
    codex::Codex,
};

#[derive(Clone)]
pub struct Agent {
    pub key: Option<Arc<str>>,
    executable: PathBuf,
}

impl Agent {
    pub fn from_environment(api_dir: &Path) -> Self {
        let file = dotenvy::from_path_iter(api_dir.join(".env"))
            .ok()
            .into_iter()
            .flatten()
            .filter_map(Result::ok)
            .collect::<std::collections::HashMap<_, _>>();
        let setting = |name: &str| {
            std::env::var(name)
                .ok()
                .or_else(|| file.get(name).cloned())
                .filter(|value| !value.trim().is_empty())
        };
        Self {
            key: setting("OPENAI_API_KEY").map(|value| Arc::from(value.trim())),
            executable: setting("STUDIO_CODEX_BIN")
                .map_or_else(|| PathBuf::from("codex"), PathBuf::from),
        }
    }

    pub async fn start(&self, directory: &Path) -> Result<Codex> {
        let key = self
            .key
            .as_deref()
            .context("apps/api/.env に OPENAI_API_KEY を設定してください。")?;
        Codex::start(&self.executable, key, directory, INSTRUCTIONS, tools()).await
    }

    pub async fn create_artifact(
        &self,
        http: &reqwest::Client,
        tool: &str,
        args: &Value,
    ) -> Result<Artifact> {
        match tool {
            "run_python" => {
                agent_media::run_python(
                    args["filename"]
                        .as_str()
                        .context("ファイル名を指定してください。")?,
                    args["code"]
                        .as_str()
                        .context("Python のコードを指定してください。")?,
                )
                .await
            }
            "generate_image" => {
                agent_media::generate_image(
                    http,
                    self.key
                        .as_deref()
                        .context("API キーが設定されていません。")?,
                    args["prompt"]
                        .as_str()
                        .context("画像の説明を入力してください。")?,
                )
                .await
            }
            _ => anyhow::bail!("この操作には対応していません。"),
        }
    }
}
