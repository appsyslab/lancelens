use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::services::outbound::{self, Service};
use crate::services::{parser, store};
use crate::support::lancelens::{LanceLensDatabase, WorkspaceSettings};

const GDRIVE_FOLDER_PREFIX: &str = "gdrive://Contracts/2026";
const GOOGLE_DOC_MIME: &str = "application/vnd.google-apps.document";
const GOOGLE_SHEET_MIME: &str = "application/vnd.google-apps.spreadsheet";
const GOOGLE_SLIDES_MIME: &str = "application/vnd.google-apps.presentation";

struct SimulatedDriveFile {
    filename: &'static str,
    google_mime: &'static str,
    content: &'static str,
}

const SIMULATED_DRIVE_DELTA: &[SimulatedDriveFile] = &[SimulatedDriveFile {
    filename: "Vanguard_Analytics_MSA_2027.pdf",
    google_mime: GOOGLE_DOC_MIME,
    content: "MASTER SERVICES AGREEMENT\n\nVendor: Vanguard Analytics Corp\nEffective Date: 2026-12-01\n\nPricing & Renewal:\nAnnual subscription fee: $112,500 billed annually Net 30.\nRenewal Date: 2027-12-01. Auto-Renew: Yes, unless written notice is provided 60 days prior.\n\nLiability Cap:\nAggregate liability is capped at 2x annual fees paid in the preceding twelve (12) months.",
}];

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct DriveSyncResult {
    pub added: usize,
    pub updated: usize,
    pub tombstoned: usize,
    pub skipped_unchanged: usize,
    pub cursor: String,
    pub table_version: u64,
    pub summary: String,
}

pub fn export_mime_for(google_mime: &str) -> (&'static str, &'static str) {
    match google_mime {
        GOOGLE_DOC_MIME => ("application/pdf", "pdf"),
        GOOGLE_SHEET_MIME => ("text/csv", "csv"),
        GOOGLE_SLIDES_MIME => (
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "docx",
        ),
        _ => ("application/octet-stream", "bin"),
    }
}

pub fn run_incremental_sync(db: &mut LanceLensDatabase, timestamp: &str) -> DriveSyncResult {
    let mut added = 0_usize;
    let updated = 0_usize;
    let tombstoned = 0_usize;
    let mut skipped_unchanged = db.sources.iter().filter(|doc| doc.source_type == "gdrive").count();

    for remote in SIMULATED_DRIVE_DELTA {
        let hash = parser::content_hash(remote.content.as_bytes());
        if db.sources.iter().any(|doc| doc.content_hash == hash) {
            continue;
        }

        let (export_mime, _ext) = export_mime_for(remote.google_mime);
        let inserted = store::ingest_document(
            db,
            remote.filename.to_string(),
            "gdrive".into(),
            remote.content.to_string(),
            timestamp.to_string(),
        );

        if let Some(doc) = db.sources.iter_mut().find(|d| d.doc_id == inserted.doc_id) {
            doc.external_uri = format!("{GDRIVE_FOLDER_PREFIX}/{}", remote.filename);
            doc.mime_type = export_mime.into();
        }

        added += 1;
    }

    if added == 0 && skipped_unchanged == 0 {
        skipped_unchanged = SIMULATED_DRIVE_DELTA.len();
    }

    let cursor = format!("drive-changes-v{}", db.table_version);
    let summary = if added == 0 && updated == 0 && tombstoned == 0 {
        format!("No changes detected ({skipped_unchanged} unchanged Drive files at cursor {cursor}).")
    } else {
        format!(
            "Synced {added} added, {updated} updated, {tombstoned} tombstoned, {skipped_unchanged} unchanged at cursor {cursor}."
        )
    };

    DriveSyncResult {
        added,
        updated,
        tombstoned,
        skipped_unchanged,
        cursor,
        table_version: db.table_version,
        summary,
    }
}

pub fn tombstone_document(db: &mut LanceLensDatabase, doc_id: &str) -> bool {
    let sources_before = db.sources.len();
    let extractions_before = db.extractions.len();
    let chunks_before = db.chunks.len();

    db.sources.retain(|doc| doc.doc_id != doc_id);
    db.extractions.retain(|field| field.doc_id != doc_id);
    db.chunks.retain(|chunk| chunk.doc_id != doc_id);

    let removed = db.sources.len() != sources_before
        || db.extractions.len() != extractions_before
        || db.chunks.len() != chunks_before;

    if removed {
        db.table_version += 1;
    }

    removed
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub struct OAuthStatus {
    pub configured: bool,
    pub has_client_id: bool,
    pub has_client_secret: bool,
    pub has_refresh_token: bool,
    pub folder_id: Option<String>,
}

pub fn oauth_status() -> OAuthStatus {
    let has_env = |key: &str| std::env::var(key).ok().is_some_and(|v| !v.trim().is_empty());
    let has_client_id = has_env("GOOGLE_CLIENT_ID");
    let has_client_secret = has_env("GOOGLE_CLIENT_SECRET");
    let has_refresh_token = has_env("GOOGLE_REFRESH_TOKEN");
    let folder_id = std::env::var("GOOGLE_DRIVE_FOLDER_ID")
        .ok()
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty());

    OAuthStatus {
        configured: has_client_id && has_client_secret && has_refresh_token,
        has_client_id,
        has_client_secret,
        has_refresh_token,
        folder_id,
    }
}

pub async fn list_changes_live(
    settings: &WorkspaceSettings,
    access_token: &str,
    page_token: &str,
) -> Result<Value, String> {
    let url = format!(
        "https://www.googleapis.com/drive/v3/changes?pageToken={page_token}&fields=newStartPageToken,changes(fileId,removed,file(id,name,mimeType,size,modifiedTime))"
    );
    let response = outbound::get(settings, Service::GoogleDrive, &url)?
        .token(access_token)
        .accept_json()
        .await
        .map_err(|err| format!("Google Drive Changes API request failed: {err}"))?;

    if !response.successful() {
        return Err(format!(
            "Google Drive API returned HTTP {}: {}",
            response.status(),
            response.text().chars().take(280).collect::<String>()
        ));
    }

    response
        .json()
        .map_err(|err| format!("Invalid JSON from Google Drive API: {err}"))
}
