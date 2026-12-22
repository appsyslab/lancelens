use std::fs::{self, File};
use std::io::{ErrorKind, Write};
use std::path::Path;

use serde::Serialize;
use serde::de::DeserializeOwned;
use uuid::Uuid;

#[derive(Debug, thiserror::Error)]
pub enum JsonFileError {
    #[error(
        "LanceLens can't read {path}, so it stopped. The file has not been changed. Restore a backup of it if you have one. To start fresh, move the file to another folder and reload. Details: {reason}"
    )]
    Unreadable { path: String, reason: String },

    #[error(
        "LanceLens couldn't save {path}, so your last change was not kept. Check that the disk has free space and that the folder can be written to, then try again. Details: {reason}"
    )]
    Unsaved { path: String, reason: String },
}

/// Returns `None` only when the file does not exist.
pub fn read<T: DeserializeOwned>(path: &Path) -> Result<Option<T>, JsonFileError> {
    let unreadable = |reason: String| JsonFileError::Unreadable {
        path: path.display().to_string(),
        reason,
    };

    match fs::read(path) {
        Ok(raw) => serde_json::from_slice(&raw)
            .map(Some)
            .map_err(|err| unreadable(err.to_string())),
        Err(err) if err.kind() == ErrorKind::NotFound => Ok(None),
        Err(err) => Err(unreadable(err.to_string())),
    }
}

/// Replaces the file in one step, so an interrupted save leaves the previous version intact.
pub fn write<T: Serialize>(path: &Path, value: &T) -> Result<(), JsonFileError> {
    let temporary = path.with_extension(format!("{}.tmp", Uuid::new_v4()));
    let result = write_and_swap(path, &temporary, value);
    if result.is_err() {
        let _ = fs::remove_file(&temporary);
    }
    result.map_err(|err| JsonFileError::Unsaved {
        path: path.display().to_string(),
        reason: err.to_string(),
    })
}

fn write_and_swap<T: Serialize>(path: &Path, temporary: &Path, value: &T) -> std::io::Result<()> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    let mut file = File::create(temporary)?;
    file.write_all(&serde_json::to_vec_pretty(value)?)?;
    file.sync_all()?;
    fs::rename(temporary, path)
}
