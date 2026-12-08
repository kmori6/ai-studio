use std::{env, path::Path, process::Stdio, time::Duration};

use anyhow::{Context, Result, ensure};
use serde_json::{Value, json};
use tokio::{
    io::{AsyncBufReadExt, AsyncWriteExt, BufReader, Lines},
    process::{Child, ChildStdin, ChildStdout, Command},
    time::timeout,
};

pub struct Codex {
    _child: Child,
    input: ChildStdin,
    output: Lines<BufReader<ChildStdout>>,
    next_id: u64,
    pub thread_id: String,
}

impl Codex {
    pub async fn start(
        executable: &Path,
        key: &str,
        directory: &Path,
        instructions: &str,
        tools: Value,
    ) -> Result<Self> {
        let state = directory.join("codex");
        tokio::fs::create_dir(&state).await?;
        let mut command = Command::new(executable);
        command
            .args([
                "app-server",
                "--listen",
                "stdio://",
                "--disable",
                "shell_tool",
                "--disable",
                "apps",
                "--disable",
                "plugins",
                "-c",
                "check_for_update_on_startup=false",
                "-c",
                "web_search=\"disabled\"",
                "-c",
                "cli_auth_credentials_store=\"ephemeral\"",
                "-c",
                "model_reasoning_effort=\"high\"",
            ])
            .current_dir(directory)
            .env_clear()
            .env("CODEX_HOME", state)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .kill_on_drop(true);
        let path = env::var_os("PATH").unwrap_or_default();
        let bin_dir = executable.parent().filter(|_| executable.is_absolute());
        command.env(
            "PATH",
            env::join_paths(
                bin_dir
                    .into_iter()
                    .map(Path::to_path_buf)
                    .chain(env::split_paths(&path)),
            )?,
        );
        let mut child = command.spawn().context("Start Codex App Server")?;
        let input = child.stdin.take().context("Open Codex stdin")?;
        let output = BufReader::new(child.stdout.take().context("Open Codex stdout")?).lines();
        let mut codex = Self {
            _child: child,
            input,
            output,
            next_id: 1,
            thread_id: String::new(),
        };
        timeout(Duration::from_secs(25), async {
            codex
                .call(
                    "initialize",
                    json!({
                        "clientInfo":{"name":"ai-studio","version":env!("CARGO_PKG_VERSION")},
                        "capabilities":{"experimentalApi":true}
                    }),
                )
                .await?;
            codex.send(json!({"method":"initialized"})).await?;
            let account = codex
                .call("account/login/start", json!({"type":"apiKey","apiKey":key}))
                .await?;
            ensure!(
                account["type"] == "apiKey",
                "Codex did not select API key authentication"
            );
            let thread = codex
                .call(
                    "thread/start",
                    json!({
                        "ephemeral":true,
                        "sandbox":"read-only",
                        "approvalPolicy":"never",
                        "model":"gpt-6-luna",
                        "developerInstructions":instructions,
                        "dynamicTools":tools
                    }),
                )
                .await?;
            codex.thread_id = thread["thread"]["id"]
                .as_str()
                .context("Missing Codex thread ID")?
                .to_owned();
            Ok::<_, anyhow::Error>(())
        })
        .await
        .context("Codex startup timed out")??;
        Ok(codex)
    }

    pub async fn send(&mut self, value: Value) -> Result<()> {
        let mut line = serde_json::to_vec(&value)?;
        line.push(b'\n');
        self.input.write_all(&line).await?;
        self.input.flush().await?;
        Ok(())
    }

    pub async fn read(&mut self) -> Result<Value> {
        let line = self
            .output
            .next_line()
            .await?
            .context("Codex connection closed")?;
        Ok(serde_json::from_str(&line)?)
    }

    pub async fn request(&mut self, method: &str, params: Value) -> Result<u64> {
        let id = self.next_id;
        self.next_id += 1;
        self.send(json!({"id":id,"method":method,"params":params}))
            .await?;
        Ok(id)
    }

    async fn call(&mut self, method: &str, params: Value) -> Result<Value> {
        let id = self.request(method, params).await?;
        loop {
            let message = self.read().await?;
            if message["id"] == id {
                ensure!(
                    message.get("error").is_none(),
                    "Codex request failed: {method}"
                );
                return Ok(message["result"].clone());
            }
        }
    }

    pub async fn tool_result(&mut self, id: Value, success: bool, text: &str) -> Result<()> {
        self.send(json!({
            "id": id,
            "result": {"success":success,"contentItems":[{"type":"inputText","text":text}]}
        }))
        .await
    }
}
