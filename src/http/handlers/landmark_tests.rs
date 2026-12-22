use std::time::Instant;

use laravel::prelude::*;
use serde_json::{Value, json};

use crate::services::{landmark, landmark_client, store};

pub async fn store() -> laravel::Result<Json<Value>> {
    let configured = landmark::is_configured();
    let endpoint = landmark::resolve_api_url();
    let template = landmark::find_template("saas_contract")?;
    let started = Instant::now();

    if !configured {
        return Ok(Json(json!({
            "ok": false,
            "configured": false,
            "endpoint": endpoint,
            "latency_ms": started.elapsed().as_millis() as u64,
            "fields_found": 0,
            "error": "LANDBASE_API_KEY is not configured.",
        })));
    }

    Ok(
        match landmark_client::test_key(&store::load()?.settings, &template).await {
            Ok(fields_found) => Json(json!({
                "ok": true,
                "configured": true,
                "endpoint": endpoint,
                "latency_ms": started.elapsed().as_millis() as u64,
                "fields_found": fields_found,
                "error": Value::Null,
            })),
            Err(err) => Json(json!({
                "ok": false,
                "configured": true,
                "endpoint": endpoint,
                "latency_ms": started.elapsed().as_millis() as u64,
                "fields_found": 0,
                "error": err,
            })),
        },
    )
}
