use std::sync::Arc;

use anyhow::Result;
use async_trait::async_trait;
use serde::Serialize;
use tokio::sync::{Mutex, OwnedMutexGuard};

use crate::domain::{
    asr::AsrProfile,
    model::{Model, Service},
};

#[derive(Serialize)]
pub struct RuntimeState {
    pub loaded: bool,
    pub busy: bool,
    pub device: Option<String>,
}

#[derive(Serialize)]
pub struct ModelState {
    pub service: &'static str,
    pub id: &'static str,
    pub label: &'static str,
    pub bytes: u64,
    pub stored: bool,
    pub downloaded_bytes: Option<u64>,
    pub partial_bytes: u64,
    pub runtime: RuntimeState,
}

#[async_trait]
pub trait InferenceService: Send + Sync {
    async fn start(&self, asr_profile: AsrProfile) -> Result<()>;
    async fn stop(&self) -> Result<()>;
    async fn running(&self) -> Result<bool>;
    async fn device(&self) -> Option<String>;
}

#[async_trait]
pub trait ModelStore: Send + Sync {
    async fn stored(&self) -> Result<bool>;
    fn download_progress(&self) -> Option<u64>;
    async fn partial_bytes(&self) -> Result<u64>;
    async fn cancel_download(&self) -> bool;
    async fn ensure(&self) -> Result<()>;
    async fn delete(&self) -> Result<()>;
}

pub enum StudioError {
    Busy,
    InUse,
    DownloadCancelled,
    Storage(anyhow::Error),
    Runtime(anyhow::Error),
}

#[derive(Debug)]
pub struct DownloadCancelled;

impl std::fmt::Display for DownloadCancelled {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str("Model download cancelled")
    }
}

impl std::error::Error for DownloadCancelled {}

impl StudioError {
    fn transfer(error: anyhow::Error) -> Self {
        if error.is::<DownloadCancelled>() {
            Self::DownloadCancelled
        } else {
            Self::Storage(error)
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub struct ActiveService {
    service: Service,
    asr_profile: AsrProfile,
}

pub type Lease = OwnedMutexGuard<Option<ActiveService>>;

pub struct ManagedService {
    pub model: &'static Model,
    pub runtime: Box<dyn InferenceService>,
    pub files: Box<dyn ModelStore>,
}

pub struct Studio {
    asr: ManagedService,
    tts: ManagedService,
    translation: ManagedService,
    text_translation: ManagedService,
    decision: ManagedService,
    full_duplex: ManagedService,
    llm: ManagedService,
    operation: Arc<Mutex<Option<ActiveService>>>,
}

impl Studio {
    pub fn new(
        asr: ManagedService,
        tts: ManagedService,
        translation: ManagedService,
        text_translation: ManagedService,
        decision: ManagedService,
        full_duplex: ManagedService,
        llm: ManagedService,
    ) -> Self {
        Self {
            asr,
            tts,
            translation,
            text_translation,
            decision,
            full_duplex,
            llm,
            operation: Arc::new(Mutex::new(None)),
        }
    }

    fn managed(&self, service: Service) -> &ManagedService {
        match service {
            Service::Asr => &self.asr,
            Service::Tts => &self.tts,
            Service::Translation => &self.translation,
            Service::TextTranslation => &self.text_translation,
            Service::Decision => &self.decision,
            Service::FullDuplex => &self.full_duplex,
            Service::Llm => &self.llm,
        }
    }

    pub async fn status(&self, service: Service) -> RuntimeState {
        let device = self.managed(service).runtime.device().await;
        RuntimeState {
            loaded: device.is_some(),
            busy: self.operation.try_lock().is_err(),
            device,
        }
    }

    pub async fn model_state(&self, service: Service) -> Result<ModelState, StudioError> {
        let managed = self.managed(service);
        let stored = managed.files.stored().await.map_err(StudioError::Storage)?;
        let downloaded_bytes = managed.files.download_progress();
        Ok(ModelState {
            service: service.slug(),
            id: managed.model.id,
            label: managed.model.label,
            bytes: managed.model.bytes(),
            stored,
            downloaded_bytes,
            partial_bytes: if stored || downloaded_bytes.is_some() {
                0
            } else {
                managed
                    .files
                    .partial_bytes()
                    .await
                    .map_err(StudioError::Storage)?
            },
            runtime: self.status(service).await,
        })
    }

    fn try_operation(&self) -> Result<Lease, StudioError> {
        self.operation
            .clone()
            .try_lock_owned()
            .map_err(|_| StudioError::Busy)
    }

    pub async fn session(
        self: &Arc<Self>,
        service: Service,
        asr_profile: Option<AsrProfile>,
    ) -> Result<Lease, StudioError> {
        let mut operation = self.try_operation()?;
        let studio = Arc::clone(self);
        // Keep the GPU reserved until a Docker startup finishes, even if the browser disconnects.
        tokio::spawn(async move {
            let managed = studio.managed(service);
            let requested = ActiveService {
                service,
                asr_profile: asr_profile
                    .or(operation
                        .filter(|active| active.service == service)
                        .map(|active| active.asr_profile))
                    .unwrap_or_default(),
            };
            if *operation != Some(requested) || managed.runtime.device().await.is_none() {
                managed
                    .files
                    .ensure()
                    .await
                    .map_err(StudioError::transfer)?;
                // Check Docker itself because a container can outlive a gateway restart.
                for other in Service::ALL.into_iter().filter(|other| *other != service) {
                    studio
                        .managed(other)
                        .runtime
                        .stop()
                        .await
                        .map_err(StudioError::Runtime)?;
                }
                *operation = None;
                managed
                    .runtime
                    .start(requested.asr_profile)
                    .await
                    .map_err(StudioError::Runtime)?;
                *operation = Some(requested);
            }
            Ok(operation)
        })
        .await
        .map_err(|error| StudioError::Runtime(error.into()))?
    }

    pub async fn stop(self: &Arc<Self>, service: Service) -> Result<(), StudioError> {
        let mut operation = self.try_operation()?;
        let studio = Arc::clone(self);
        tokio::spawn(async move {
            studio
                .managed(service)
                .runtime
                .stop()
                .await
                .map_err(StudioError::Runtime)?;
            if operation.is_some_and(|active| active.service == service) {
                *operation = None;
            }
            Ok(())
        })
        .await
        .map_err(|error| StudioError::Runtime(error.into()))?
    }

    pub async fn download(self: &Arc<Self>, service: Service) -> Result<(), StudioError> {
        let operation = self.try_operation()?;
        let studio = Arc::clone(self);
        tokio::spawn(async move {
            let _operation = operation;
            let managed = studio.managed(service);
            if managed
                .runtime
                .running()
                .await
                .map_err(StudioError::Runtime)?
            {
                return Err(StudioError::InUse);
            }
            managed.files.ensure().await.map_err(StudioError::transfer)
        })
        .await
        .map_err(|error| StudioError::Storage(error.into()))?
    }

    pub async fn cancel_download(&self, service: Service) -> Result<bool, StudioError> {
        let files = &self.managed(service).files;
        Ok(files.cancel_download().await && !files.stored().await.map_err(StudioError::Storage)?)
    }

    pub async fn delete(&self, service: Service) -> Result<(), StudioError> {
        let _operation = self.try_operation()?;
        let managed = self.managed(service);
        if managed
            .runtime
            .running()
            .await
            .map_err(StudioError::Runtime)?
        {
            return Err(StudioError::InUse);
        }
        managed.files.delete().await.map_err(StudioError::Storage)
    }
}
