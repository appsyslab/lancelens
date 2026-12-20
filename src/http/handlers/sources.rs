use laravel::inertia::{self, Page, props};
use laravel::prelude::*;

use crate::services::{file_extract, parser, store};
use crate::support::lancelens::SourceStatus;

#[laravel::input]
#[validate(anyone)]
pub struct NewSourceInput {
    #[validate(required)]
    pub filename: String,
    #[validate(required)]
    pub content: String,
    pub source_type: Option<String>,
}

#[laravel::input]
#[validate(anyone)]
pub struct FileUploadInput {
    #[validate(required)]
    pub filename: String,
    #[validate(required)]
    pub content_base64: String,
    pub mime_type: Option<String>,
}

pub async fn index() -> Page {
    let db = store::load();
    let total_chars: usize = db.sources.iter().map(|s| s.full_text.len()).sum();
    let estimated_landmark_cost = parser::estimate_landmark_cost_usd(total_chars);

    inertia::render(
        "Sources/Index",
        props! {
            sources => db.sources,
            chunkCount => db.chunks.len(),
            settings => db.settings,
            estimatedLandmarkCost => estimated_landmark_cost,
        },
    )
}

pub async fn store(Valid(input): Valid<NewSourceInput>) -> laravel::Result<Redirect> {
    let mut db = store::load();
    let filename = if input.filename.trim().is_empty() {
        "untitled_document.txt".to_string()
    } else {
        input.filename.trim().to_string()
    };
    let source_type = input.source_type.unwrap_or_else(|| "upload".into());
    let timestamp = "2026-12-18 12:35".to_string();

    store::ingest_document(&mut db, filename, source_type, input.content, timestamp);
    let _ = store::save(&db);

    Ok(Redirect::to("/sources"))
}

pub async fn upload(Valid(input): Valid<FileUploadInput>) -> laravel::Result<Redirect> {
    let mut db = store::load();
    let filename = if input.filename.trim().is_empty() {
        "untitled_document.txt".to_string()
    } else {
        input.filename.trim().to_string()
    };

    let raw_bytes = file_extract::decode_base64(&input.content_base64)
        .unwrap_or_else(|| input.content_base64.as_bytes().to_vec());
    let raw_hash = parser::content_hash(&raw_bytes);

    if db.sources.iter().any(|s| s.content_hash == raw_hash) {
        return Ok(Redirect::to("/sources"));
    }

    let extracted = file_extract::extract_bytes(&filename, &raw_bytes);
    let timestamp = "2026-12-18 12:35".to_string();

    let doc = store::ingest_document(
        &mut db,
        filename,
        "upload".into(),
        extracted.text.clone(),
        timestamp,
    );

    if let Some(entry) = db.sources.iter_mut().find(|s| s.doc_id == doc.doc_id) {
        entry.content_hash = raw_hash;
        entry.file_size_bytes = extracted.byte_size;
        entry.storage_mode = parser::storage_mode_for(extracted.byte_size);
        entry.page_count = extracted.page_count;
        entry.mime_type = input
            .mime_type
            .map(|m| m.trim().to_string())
            .filter(|m| !m.is_empty())
            .unwrap_or(extracted.mime_type);
        entry.error_message = extracted.ocr_warning;
        if extracted.needs_ocr {
            entry.status = SourceStatus::ReviewNeeded;
        }
    }

    let _ = store::save(&db);

    Ok(Redirect::to("/sources"))
}
