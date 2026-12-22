use laravel::prelude::*;
use serde_json::json;

use crate::http::handlers::landmark_tests;
use crate::services::{lance, store};

#[laravel::query]
pub struct SearchQuery {
    pub q: Option<String>,
}

pub fn routes(route: &mut Router) {
    route.get("/version", async || {
        Json(json!({
            "app": "LanceLens",
            "laravel": laravel::VERSION,
            "lancedb": lance::LANCE_ENGINE_VERSION,
        }))
    });

    route.get("/v1/lance/status", async || {
        let status = lance::status().await;
        Json(status)
    });

    route.post("/v1/lance/sync", async || {
        let db = store::load();
        match lance::sync_database(&db).await {
            Ok(report) => Json(json!({ "ok": true, "report": report })),
            Err(err) => Json(json!({ "ok": false, "error": err.to_string() })),
        }
    });

    route.post("/v1/landmark/test", landmark_tests::store);

    route.get("/v1/collections/default/records", async || {
        let db = store::load();
        let (rows, summary) = store::build_grid(&db);
        Json(json!({
            "collection": "saas_contracts",
            "table_version": db.table_version,
            "summary": summary,
            "records": rows,
        }))
    });

    route.get(
        "/v1/collections/default/query",
        async |Query(params): Query<SearchQuery>| {
            let db = store::load();
            let query = params.q.unwrap_or_default();
            let hits = store::search_chunks(&db, &query, 10);
            Json(json!({
                "collection": "saas_contracts",
                "query": query,
                "mode": "fts_bm25",
                "table_version": db.table_version,
                "hits": hits,
            }))
        },
    );
}
