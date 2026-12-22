use laravel::inertia::{self, Page, props};
use laravel::prelude::*;

use crate::services::{lance, store};

pub async fn index() -> laravel::Result<Page> {
    let lance_status = lance::status().await;
    let db = store::load()?;

    Ok(inertia::render(
        "Versions/Index",
        props! {
            lanceStatus => lance_status,
            tableVersion => db.table_version,
            docCount => db.sources.len(),
            chunkCount => db.chunks.len(),
            extractionCount => db.extractions.len(),
        },
    ))
}

pub async fn sync() -> laravel::Result<Redirect> {
    let db = store::load()?;
    if let Err(err) = lance::sync_database(&db).await {
        tracing::warn!(error = %err, "Failed to sync LanceLens database to LanceDB");
    }

    Ok(Redirect::to("/versions"))
}
