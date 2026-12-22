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

    route.post("/v1/lance/sync", async || -> laravel::Result<_> {
        let db = store::load()?;
        match lance::sync_database(&db).await {
            Ok(report) => Ok(Json(json!({ "ok": true, "report": report }))),
            Err(err) => Ok(Json(json!({ "ok": false, "error": err.to_string() }))),
        }
    });

    route.post("/v1/landmark/test", landmark_tests::store);

    route.get("/v1/collections/default/records", async || -> laravel::Result<_> {
        let db = store::load()?;
        let (rows, summary) = store::build_grid(&db);
        Ok(Json(json!({
            "collection": "saas_contracts",
            "table_version": db.table_version,
            "summary": summary,
            "records": rows,
        })))
    });

    route.get(
        "/v1/collections/default/query",
        async |Query(params): Query<SearchQuery>| -> laravel::Result<_> {
            let db = store::load()?;
            let query = params.q.unwrap_or_default();
            let hits = store::search_chunks(&db, &query, 10);
            Ok(Json(json!({
                "collection": "saas_contracts",
                "query": query,
                "mode": "fts_bm25",
                "table_version": db.table_version,
                "hits": hits,
            })))
        },
    );
}
