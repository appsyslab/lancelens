use laravel::prelude::*;

use crate::http::handlers::{
    alerts, ask, collections, extractions, gdrive_syncs, onboarding, playbooks, reviews, settings, sources,
    vector_indexes, versions,
};

pub fn routes(route: &mut Router) {
    route.get("/", collections::index);
    route.get("/onboarding", onboarding::index);
    route.get("/review", reviews::index);
    route.post("/review", reviews::store);
    route.get("/ask", ask::index);
    route.get("/schema", extractions::index);
    route.post("/schema/preview", extractions::preview);
    route.post("/schema/run", extractions::run_batch);
    route.post("/schema/templates", extractions::store_template);
    route.post("/schema/templates/delete", extractions::destroy_template);
    route.get("/alerts", alerts::index);
    route.get("/playbooks", playbooks::index);
    route.get("/sources", sources::index);
    route.post("/sources", sources::store);
    route.post("/sources/upload", sources::upload);
    route.post("/sources/gdrive/sync", gdrive_syncs::store);
    route.post("/sources/gdrive/tombstone", gdrive_syncs::destroy);
    route.post("/sources/vectors/build", vector_indexes::store);
    route.get("/versions", versions::index);
    route.post("/versions/sync", versions::sync);
    route.get("/settings", settings::show);
    route.post("/settings", settings::update);

    route.fallback(async || laravel::abort(404));
}
