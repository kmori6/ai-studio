use std::{
    fs::Permissions,
    future::Future,
    io::ErrorKind,
    os::unix::fs::PermissionsExt,
    path::{Path, PathBuf},
    sync::{
        Mutex,
        atomic::{AtomicU64, Ordering},
    },
};

use anyhow::{Result, ensure};
use async_trait::async_trait;
use sha2::{Digest, Sha256};
use tokio::{fs, io::AsyncReadExt, sync::watch};

use super::model_transfer;
use crate::{
    application::{DownloadCancelled, ModelStore},
    domain::model::{Artifact, Model},
};

const IDLE: u64 = u64::MAX;

pub struct ModelFolder {
    root: PathBuf,
    model: &'static Model,
    http: reqwest::Client,
    progress: AtomicU64,
    cancel: Mutex<Option<watch::Sender<()>>>,
}

impl ModelFolder {
    pub fn new(root: PathBuf, model: &'static Model, http: reqwest::Client) -> Self {
        Self {
            root,
            model,
            http,
            progress: AtomicU64::new(IDLE),
            cancel: Mutex::new(None),
        }
    }

    fn directory(&self) -> PathBuf {
        self.model
            .bundle
            .map_or_else(|| self.root.clone(), |dir| self.root.join(dir))
    }

    fn partial_directory(&self) -> PathBuf {
        self.root.join(format!(
            ".partial-{}",
            &self.model.artifacts[0].sha256[..16]
        ))
    }

    async fn verified(&self) -> Result<bool> {
        if !self.stored().await? {
            return Ok(false);
        }
        for artifact in self.model.artifacts {
            if !matches_digest(&self.directory(), artifact).await? {
                return Ok(false);
            }
        }
        Ok(true)
    }

    fn begin(&self) -> (Download<'_>, watch::Receiver<()>) {
        let (send, receive) = watch::channel(());
        *self.cancel.lock().unwrap() = Some(send);
        self.progress.store(0, Ordering::Release);
        (Download(self), receive)
    }

    async fn prepare_files(&self, pending: &Path) -> Result<()> {
        let files = pending.join("files");
        fs::create_dir_all(&files).await?;
        self.progress
            .store(self.partial_bytes().await?, Ordering::Relaxed);
        let installed = self.directory();
        let reuse_bundle = self.model.bundle.is_some()
            && fs::symlink_metadata(&installed)
                .await
                .is_ok_and(|info| info.is_dir());
        for artifact in self.model.artifacts {
            let path = files.join(artifact.filename);
            if let Some(parent) = path.parent() {
                fs::create_dir_all(parent).await?;
            }
            let source = installed.join(artifact.filename);
            if reuse_bundle
                && fs::symlink_metadata(&source)
                    .await
                    .is_ok_and(|info| info.is_file() && info.len() == artifact.bytes)
                && matches_digest(&installed, artifact).await?
            {
                // Upgrading a bundle only transfers files that are missing or changed.
                let resumed = model_transfer::partial_bytes(pending, artifact).await?;
                ignore_missing(fs::remove_file(&path).await)?;
                fs::hard_link(source, path).await?;
                self.progress
                    .fetch_add(artifact.bytes - resumed, Ordering::Relaxed);
                continue;
            }
            let url = self.model.url(artifact);
            model_transfer::complete(pending, &self.http, &url, artifact, |bytes| {
                self.progress.fetch_add(bytes, Ordering::Relaxed);
            })
            .await?;
            if !matches_digest(&files, artifact).await? {
                model_transfer::reset(pending, artifact).await?;
                anyhow::bail!("{} checksum did not match", artifact.filename);
            }
            fs::set_permissions(files.join(artifact.filename), Permissions::from_mode(0o644))
                .await?;
        }
        Ok(())
    }

    async fn delete_installed(&self) -> Result<()> {
        if self.model.bundle.is_some() {
            return remove_path(self.directory()).await;
        }
        for artifact in self.model.artifacts {
            ignore_missing(fs::remove_file(self.root.join(artifact.filename)).await)?;
        }
        Ok(())
    }
}

struct Download<'a>(&'a ModelFolder);

impl Drop for Download<'_> {
    fn drop(&mut self) {
        let mut sender = self.0.cancel.lock().unwrap();
        self.0.progress.store(IDLE, Ordering::Release);
        *sender = None;
    }
}

async fn until_cancelled<T>(
    cancel: &mut watch::Receiver<()>,
    future: impl Future<Output = Result<T>>,
) -> Result<T> {
    tokio::select! {
        biased;
        _ = cancel.changed() => Err(DownloadCancelled.into()),
        result = future => result,
    }
}

async fn matches_digest(directory: &Path, artifact: &Artifact) -> Result<bool> {
    let mut buffer = vec![0; 1024 * 1024];
    let mut file = fs::File::open(directory.join(artifact.filename)).await?;
    ensure!(
        file.metadata().await?.len() == artifact.bytes,
        "{} size did not match",
        artifact.filename
    );
    let mut digest = Sha256::new();
    loop {
        let count = file.read(&mut buffer).await?;
        if count == 0 {
            break;
        }
        digest.update(&buffer[..count]);
    }
    Ok(format!("{:x}", digest.finalize()) == artifact.sha256)
}

async fn remove_path(path: PathBuf) -> Result<()> {
    match fs::symlink_metadata(&path).await {
        Ok(info) if info.is_dir() => ignore_missing(fs::remove_dir_all(path).await),
        Ok(_) => ignore_missing(fs::remove_file(path).await),
        Err(error) => ignore_missing(Err(error)),
    }
}

fn ignore_missing(result: std::io::Result<()>) -> Result<()> {
    match result {
        Ok(()) => Ok(()),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(()),
        Err(error) => Err(error.into()),
    }
}

#[async_trait]
impl ModelStore for ModelFolder {
    async fn stored(&self) -> Result<bool> {
        let directory = self.directory();
        if self.model.bundle.is_some() {
            match fs::symlink_metadata(&directory).await {
                Ok(info) if info.is_dir() => {}
                Ok(_) => return Ok(false),
                Err(error) if error.kind() == ErrorKind::NotFound => return Ok(false),
                Err(error) => return Err(error.into()),
            }
        }
        for artifact in self.model.artifacts {
            match fs::symlink_metadata(directory.join(artifact.filename)).await {
                Ok(info) if info.is_file() && info.len() == artifact.bytes => {}
                Ok(_) => return Ok(false),
                Err(error) if error.kind() == ErrorKind::NotFound => return Ok(false),
                Err(error) => return Err(error.into()),
            }
        }
        Ok(true)
    }

    fn download_progress(&self) -> Option<u64> {
        let bytes = self.progress.load(Ordering::Acquire);
        (bytes != IDLE).then_some(bytes)
    }

    async fn partial_bytes(&self) -> Result<u64> {
        let pending = self.partial_directory();
        if !fs::try_exists(&pending).await? {
            return Ok(0);
        }
        let mut bytes = 0;
        for artifact in self.model.artifacts {
            bytes += model_transfer::partial_bytes(&pending, artifact).await?;
        }
        Ok(bytes)
    }

    async fn cancel_download(&self) -> bool {
        let sender = self.cancel.lock().unwrap().clone();
        let Some(sender) = sender else {
            return false;
        };
        sender.send_replace(());
        sender.closed().await;
        true
    }

    async fn ensure(&self) -> Result<()> {
        if self.verified().await? {
            return Ok(());
        }
        let (_download, mut cancel) = self.begin();
        let pending = self.partial_directory();
        until_cancelled(&mut cancel, self.prepare_files(&pending)).await?;
        let files = pending.join("files");
        if self.model.bundle.is_some() {
            self.delete_installed().await?;
            fs::rename(&files, self.directory()).await?;
        } else {
            for artifact in self.model.artifacts {
                fs::rename(
                    files.join(artifact.filename),
                    self.root.join(artifact.filename),
                )
                .await?;
            }
        }
        remove_path(pending).await
    }

    async fn delete(&self) -> Result<()> {
        self.delete_installed().await?;
        remove_path(self.partial_directory()).await
    }
}
