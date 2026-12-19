use laravel::inertia::{self, Page, props};

use crate::services::store;

pub async fn index() -> Page {
    let db = store::load();
    let (rows, summary) = store::build_grid(&db);

    inertia::render(
        "Collections/Index",
        props! {
            rows,
            summary,
            sources => db.sources,
            tableVersion => db.table_version,
        },
    )
}
