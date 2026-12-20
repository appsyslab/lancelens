use laravel::prelude::*;

use crate::services::{embeddings, store};

pub async fn store() -> laravel::Result<Redirect> {
    let db = store::load();
    let _report = embeddings::backfill_chunks(&db, &db.settings.embedding_provider).await;

    Ok(Redirect::to("/sources"))
}
