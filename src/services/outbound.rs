use laravel::http::client::{self, PendingRequest};

use crate::support::lancelens::WorkspaceSettings;

/// Services that receive workspace data over the network.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Service {
    Landbase,
    OpenAi,
    Voyage,
    GoogleDrive,
}

impl Service {
    fn name(self) -> &'static str {
        match self {
            Self::Landbase => "Landbase",
            Self::OpenAi => "OpenAI",
            Self::Voyage => "Voyage",
            Self::GoogleDrive => "Google Drive",
        }
    }
}

/// A saved key is never enough: the analyst must also have chosen the service in Settings.
pub fn allows(settings: &WorkspaceSettings, service: Service) -> bool {
    match service {
        Service::Landbase => settings.uses_landmark(),
        Service::OpenAi => settings.embedding_provider == "openai",
        Service::Voyage => settings.embedding_provider == "voyage",
        Service::GoogleDrive => !settings.is_local_only(),
    }
}

/// Every request that leaves this machine starts here or in [`get`].
pub fn post(settings: &WorkspaceSettings, service: Service, url: &str) -> Result<PendingRequest, String> {
    check(settings, service)?;
    Ok(client::post(url))
}

pub fn get(settings: &WorkspaceSettings, service: Service, url: &str) -> Result<PendingRequest, String> {
    check(settings, service)?;
    Ok(client::get(url))
}

/// Ollama runs on this machine, so local mode allows it.
pub fn post_to_ollama(path: &str) -> PendingRequest {
    client::post(format!("http://127.0.0.1:11434{path}"))
}

fn check(settings: &WorkspaceSettings, service: Service) -> Result<(), String> {
    if allows(settings, service) {
        return Ok(());
    }
    Err(format!(
        "{} is turned off in Settings, so nothing was sent.",
        service.name()
    ))
}
