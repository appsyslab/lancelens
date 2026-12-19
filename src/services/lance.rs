use std::fs;
use std::path::Path;

use lancedb::Connection;
use serde::{Deserialize, Serialize};

pub const LANCE_URI: &str = "storage/lancelens/lance";
pub const LANCE_ENGINE_VERSION: &str = "lancedb 0.42.1";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LanceStatus {
    pub engine: String,
    pub uri: String,
    pub connected: bool,
    pub tables: Vec<String>,
    pub table_count: usize,
    pub error: Option<String>,
}

pub async fn connect() -> lancedb::Result<Connection> {
    let dir = Path::new(LANCE_URI);
    if !dir.exists() {
        let _ = fs::create_dir_all(dir);
    }
    lancedb::connect(LANCE_URI).execute().await
}

pub async fn status() -> LanceStatus {
    match connect().await {
        Ok(conn) => match conn.table_names().execute().await {
            Ok(tables) => {
                let table_count = tables.len();
                LanceStatus {
                    engine: LANCE_ENGINE_VERSION.into(),
                    uri: LANCE_URI.into(),
                    connected: true,
                    tables,
                    table_count,
                    error: None,
                }
            }
            Err(err) => LanceStatus {
                engine: LANCE_ENGINE_VERSION.into(),
                uri: LANCE_URI.into(),
                connected: false,
                tables: Vec::new(),
                table_count: 0,
                error: Some(err.to_string()),
            },
        },
        Err(err) => LanceStatus {
            engine: LANCE_ENGINE_VERSION.into(),
            uri: LANCE_URI.into(),
            connected: false,
            tables: Vec::new(),
            table_count: 0,
            error: Some(err.to_string()),
        },
    }
}
