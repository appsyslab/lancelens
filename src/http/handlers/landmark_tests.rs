use std::time::Instant;

use laravel::prelude::*;
use serde_json::{Value, json};

use crate::services::{landmark, store};

const SMOKE_TEST_TEXT: &str = "Vendor: Acme Test. Annual Fee: $10,000. Renewal Date: 2027-01-01.";

pub async fn store() -> Json<Value> {
    let configured = landmark::is_configured();
    let endpoint = landmark::resolve_api_url();
    let template = landmark::find_template("saas_contract");
    let started = Instant::now();

    if !configured {
        return Json(json!({
            "ok": false,
            "configured": false,
            "endpoint": endpoint,
            "latency_ms": started.elapsed().as_millis() as u64,
            "fields_found": 0,
            "error": "LANDBASE_API_KEY is not configured.",
        }));
    }

    match landmark::extract_live(&store::load().settings, SMOKE_TEST_TEXT, &template).await {
        Ok(fields) => {
            let fields_found = fields.iter().filter(|f| f.found).count();
            Json(json!({
                "ok": true,
                "configured": true,
                "endpoint": endpoint,
                "latency_ms": started.elapsed().as_millis() as u64,
                "fields_found": fields_found,
                "error": Value::Null,
            }))
        }
        Err(err) => Json(json!({
            "ok": false,
            "configured": true,
            "endpoint": endpoint,
            "latency_ms": started.elapsed().as_millis() as u64,
            "fields_found": 0,
            "error": err,
        })),
    }
}
