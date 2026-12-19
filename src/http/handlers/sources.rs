use laravel::inertia::{self, Page, props};
use laravel::prelude::*;

use crate::services::{parser, store};

#[laravel::input]
#[validate(anyone)]
pub struct NewSourceInput {
    #[validate(required)]
    pub filename: String,
    #[validate(required)]
    pub content: String,
    pub source_type: Option<String>,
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
