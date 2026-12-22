use laravel::prelude::*;

use crate::services::{gdrive, lance, store};

#[laravel::input]
#[validate(anyone)]
pub struct TombstoneInput {
    #[validate(required)]
    pub doc_id: String,
}

pub async fn store() -> laravel::Result<Redirect> {
    let timestamp = "2026-12-18 12:35";
    let (db, _) = store::update(|db| gdrive::run_incremental_sync(db, timestamp))?;
    store::sync_to_lance(&db).await;

    Ok(Redirect::to("/sources"))
}

pub async fn destroy(Valid(input): Valid<TombstoneInput>) -> laravel::Result<Redirect> {
    store::update(|db| gdrive::tombstone_document(db, input.doc_id.trim()))?;
    let _ = lance::delete_document_atomic(input.doc_id.trim()).await;

    Ok(Redirect::to("/sources"))
}
