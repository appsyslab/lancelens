use laravel::prelude::*;

use crate::services::{gdrive, store};

#[laravel::input]
#[validate(anyone)]
pub struct TombstoneInput {
    #[validate(required)]
    pub doc_id: String,
}

pub async fn store() -> laravel::Result<Redirect> {
    let mut db = store::load();
    let timestamp = "2026-12-18 12:35";
    let _result = gdrive::run_incremental_sync(&mut db, timestamp);
    let _ = store::save(&db);

    Ok(Redirect::to("/sources"))
}

pub async fn destroy(Valid(input): Valid<TombstoneInput>) -> laravel::Result<Redirect> {
    let mut db = store::load();
    let _removed = gdrive::tombstone_document(&mut db, input.doc_id.trim());
    let _ = store::save(&db);

    Ok(Redirect::to("/sources"))
}
