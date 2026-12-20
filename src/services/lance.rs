use std::fs;
use std::path::Path;
use std::sync::Arc;

use lancedb::Connection;
use lancedb::arrow::arrow_array::{
    Array, Float32Array, Float64Array, ListArray, RecordBatch, StringArray, UInt64Array,
};
use lancedb::arrow::arrow_buffer::OffsetBuffer;
use lancedb::arrow::arrow_schema::{DataType, Field, Schema};
use lancedb::database::CreateTableMode;
use lancedb::query::ExecutableQuery;
use laravel::stream::TryStreamExt;
use serde::{Deserialize, Serialize};

use crate::services::embeddings;
use crate::support::lancelens::{
    DocumentChunk, ExtractedField, ExtractionOrigin, LanceLensDatabase, ParseLevel, ReviewStatus,
    SourceDocument, SourceStatus, StorageMode,
};

pub const LANCE_URI: &str = "storage/lancelens/lance";
pub const LANCE_ENGINE_VERSION: &str = "lancedb 0.42.1";
const TABLE_NAMES: [&str; 3] = ["sources", "extractions", "chunks"];

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LanceTableDetail {
    pub name: String,
    pub row_count: usize,
    pub version: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LanceSyncReport {
    pub tables: Vec<LanceTableDetail>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LanceSearchHit {
    pub chunk_id: String,
    pub doc_id: String,
    pub filename: String,
    pub text: String,
    pub score: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LanceStatus {
    pub engine: String,
    pub uri: String,
    pub connected: bool,
    pub tables: Vec<String>,
    pub table_count: usize,
    pub table_details: Vec<LanceTableDetail>,
    pub error: Option<String>,
}

pub async fn connect() -> lancedb::Result<Connection> {
    let dir = Path::new(LANCE_URI);
    if !dir.exists() {
        let _ = fs::create_dir_all(dir);
    }
    lancedb::connect(LANCE_URI).execute().await
}

pub async fn sync_database(db: &LanceLensDatabase) -> lancedb::Result<LanceSyncReport> {
    let conn = connect().await?;
    let mut tables = Vec::with_capacity(TABLE_NAMES.len());

    let sources_batch = build_sources_batch(&db.sources)?;
    tables.push(write_table(&conn, "sources", sources_batch).await?);

    let extractions_batch = build_extractions_batch(&db.extractions)?;
    tables.push(write_table(&conn, "extractions", extractions_batch).await?);

    let chunks_batch = build_chunks_batch(&db.chunks)?;
    tables.push(write_table(&conn, "chunks", chunks_batch).await?);

    Ok(LanceSyncReport { tables })
}

pub async fn delete_document_atomic(doc_id: &str) -> lancedb::Result<()> {
    let conn = connect().await?;
    let existing = conn.table_names().execute().await?;
    let escaped = doc_id.replace('\'', "''");
    let predicate = format!("doc_id = '{escaped}'");

    for name in TABLE_NAMES {
        if existing.iter().any(|t| t == name) {
            let table = conn.open_table(name).execute().await?;
            table.delete(predicate.as_str()).await?;
        }
    }

    Ok(())
}

pub async fn search_chunks_native(
    query_vec: &[f32],
    limit: usize,
) -> lancedb::Result<Vec<LanceSearchHit>> {
    if query_vec.is_empty() || limit == 0 {
        return Ok(Vec::new());
    }

    let conn = connect().await?;
    let existing = conn.table_names().execute().await?;
    if !existing.iter().any(|t| t == "chunks") {
        return Ok(Vec::new());
    }

    let table = conn.open_table("chunks").execute().await?;
    let batches: Vec<RecordBatch> = table.query().execute().await?.try_collect().await?;
    let mut hits = Vec::new();

    for batch in batches {
        let Some(chunk_ids) = batch
            .column_by_name("chunk_id")
            .and_then(|c| c.as_any().downcast_ref::<StringArray>())
        else {
            continue;
        };
        let Some(doc_ids) = batch
            .column_by_name("doc_id")
            .and_then(|c| c.as_any().downcast_ref::<StringArray>())
        else {
            continue;
        };
        let Some(filenames) = batch
            .column_by_name("filename")
            .and_then(|c| c.as_any().downcast_ref::<StringArray>())
        else {
            continue;
        };
        let Some(texts) = batch
            .column_by_name("text")
            .and_then(|c| c.as_any().downcast_ref::<StringArray>())
        else {
            continue;
        };
        let Some(embeddings_col) = batch
            .column_by_name("embedding")
            .and_then(|c| c.as_any().downcast_ref::<ListArray>())
        else {
            continue;
        };

        for row in 0..batch.num_rows() {
            if embeddings_col.is_null(row) {
                continue;
            }
            let values = embeddings_col.value(row);
            let Some(vec_arr) = values.as_any().downcast_ref::<Float32Array>() else {
                continue;
            };
            let row_vec: Vec<f32> = (0..vec_arr.len()).map(|i| vec_arr.value(i)).collect();
            let score = embeddings::cosine_similarity(query_vec, &row_vec);
            hits.push(LanceSearchHit {
                chunk_id: chunk_ids.value(row).to_string(),
                doc_id: doc_ids.value(row).to_string(),
                filename: filenames.value(row).to_string(),
                text: texts.value(row).to_string(),
                score,
            });
        }
    }

    hits.sort_by(|a, b| b.score.total_cmp(&a.score));
    hits.truncate(limit);
    Ok(hits)
}

pub async fn status() -> LanceStatus {
    let conn = match connect().await {
        Ok(conn) => conn,
        Err(err) => {
            return disconnected_status(err.to_string());
        }
    };

    let tables = match conn.table_names().execute().await {
        Ok(tables) => tables,
        Err(err) => {
            return disconnected_status(err.to_string());
        }
    };

    let mut table_details = Vec::with_capacity(tables.len());
    let mut error = None;

    for name in &tables {
        match conn.open_table(name).execute().await {
            Ok(table) => {
                let row_count = table.count_rows(None).await.unwrap_or(0);
                let version = table.version().await.unwrap_or(0);
                table_details.push(LanceTableDetail {
                    name: name.clone(),
                    row_count,
                    version,
                });
            }
            Err(err) => {
                error = Some(err.to_string());
            }
        }
    }

    let table_count = tables.len();
    LanceStatus {
        engine: LANCE_ENGINE_VERSION.into(),
        uri: LANCE_URI.into(),
        connected: true,
        tables,
        table_count,
        table_details,
        error,
    }
}

fn disconnected_status(error: String) -> LanceStatus {
    LanceStatus {
        engine: LANCE_ENGINE_VERSION.into(),
        uri: LANCE_URI.into(),
        connected: false,
        tables: Vec::new(),
        table_count: 0,
        table_details: Vec::new(),
        error: Some(error),
    }
}

async fn write_table(
    conn: &Connection,
    name: &str,
    batch: RecordBatch,
) -> lancedb::Result<LanceTableDetail> {
    let row_count = batch.num_rows();
    let table = conn
        .create_table(name, batch)
        .mode(CreateTableMode::Overwrite)
        .execute()
        .await?;
    let version = table.version().await?;

    Ok(LanceTableDetail {
        name: name.into(),
        row_count,
        version,
    })
}

fn build_sources_batch(sources: &[SourceDocument]) -> lancedb::Result<RecordBatch> {
    let schema = Arc::new(Schema::new(vec![
        Field::new("doc_id", DataType::Utf8, false),
        Field::new("collection", DataType::Utf8, false),
        Field::new("filename", DataType::Utf8, false),
        Field::new("source_type", DataType::Utf8, false),
        Field::new("external_uri", DataType::Utf8, false),
        Field::new("content_hash", DataType::Utf8, false),
        Field::new("mime_type", DataType::Utf8, false),
        Field::new("file_size_bytes", DataType::UInt64, false),
        Field::new("page_count", DataType::UInt64, false),
        Field::new("storage_mode", DataType::Utf8, false),
        Field::new("parse_level", DataType::Utf8, false),
        Field::new("status", DataType::Utf8, false),
        Field::new("full_text", DataType::Utf8, false),
        Field::new("updated_at", DataType::Utf8, false),
        Field::new("error_message", DataType::Utf8, true),
    ]));

    RecordBatch::try_new(
        schema,
        vec![
            Arc::new(StringArray::from(
                sources.iter().map(|s| s.doc_id.as_str()).collect::<Vec<_>>(),
            )),
            Arc::new(StringArray::from(
                sources
                    .iter()
                    .map(|s| s.collection.as_str())
                    .collect::<Vec<_>>(),
            )),
            Arc::new(StringArray::from(
                sources
                    .iter()
                    .map(|s| s.filename.as_str())
                    .collect::<Vec<_>>(),
            )),
            Arc::new(StringArray::from(
                sources
                    .iter()
                    .map(|s| s.source_type.as_str())
                    .collect::<Vec<_>>(),
            )),
            Arc::new(StringArray::from(
                sources
                    .iter()
                    .map(|s| s.external_uri.as_str())
                    .collect::<Vec<_>>(),
            )),
            Arc::new(StringArray::from(
                sources
                    .iter()
                    .map(|s| s.content_hash.as_str())
                    .collect::<Vec<_>>(),
            )),
            Arc::new(StringArray::from(
                sources
                    .iter()
                    .map(|s| s.mime_type.as_str())
                    .collect::<Vec<_>>(),
            )),
            Arc::new(UInt64Array::from(
                sources.iter().map(|s| s.file_size_bytes).collect::<Vec<_>>(),
            )),
            Arc::new(UInt64Array::from(
                sources
                    .iter()
                    .map(|s| s.page_count as u64)
                    .collect::<Vec<_>>(),
            )),
            Arc::new(StringArray::from(
                sources
                    .iter()
                    .map(|s| storage_mode_str(&s.storage_mode))
                    .collect::<Vec<_>>(),
            )),
            Arc::new(StringArray::from(
                sources
                    .iter()
                    .map(|s| parse_level_str(&s.parse_level))
                    .collect::<Vec<_>>(),
            )),
            Arc::new(StringArray::from(
                sources
                    .iter()
                    .map(|s| source_status_str(&s.status))
                    .collect::<Vec<_>>(),
            )),
            Arc::new(StringArray::from(
                sources
                    .iter()
                    .map(|s| s.full_text.as_str())
                    .collect::<Vec<_>>(),
            )),
            Arc::new(StringArray::from(
                sources
                    .iter()
                    .map(|s| s.updated_at.as_str())
                    .collect::<Vec<_>>(),
            )),
            Arc::new(StringArray::from(
                sources
                    .iter()
                    .map(|s| s.error_message.as_deref())
                    .collect::<Vec<_>>(),
            )),
        ],
    )
    .map_err(|source| lancedb::Error::Arrow { source })
}

fn build_extractions_batch(extractions: &[ExtractedField]) -> lancedb::Result<RecordBatch> {
    let schema = Arc::new(Schema::new(vec![
        Field::new("extraction_id", DataType::Utf8, false),
        Field::new("doc_id", DataType::Utf8, false),
        Field::new("filename", DataType::Utf8, false),
        Field::new("field_key", DataType::Utf8, false),
        Field::new("field_label", DataType::Utf8, false),
        Field::new("value_raw", DataType::Utf8, false),
        Field::new("value_normalized", DataType::Utf8, false),
        Field::new("numeric_value", DataType::Float64, true),
        Field::new("data_type", DataType::Utf8, false),
        Field::new("page_number", DataType::UInt64, false),
        Field::new("char_start", DataType::UInt64, false),
        Field::new("char_end", DataType::UInt64, false),
        Field::new("confidence", DataType::Float32, false),
        Field::new("origin", DataType::Utf8, false),
        Field::new("review_status", DataType::Utf8, false),
        Field::new("reviewed_by", DataType::Utf8, true),
        Field::new("reviewed_at", DataType::Utf8, true),
        Field::new("conflict_note", DataType::Utf8, true),
    ]));

    RecordBatch::try_new(
        schema,
        vec![
            Arc::new(StringArray::from(
                extractions
                    .iter()
                    .map(|f| f.extraction_id.as_str())
                    .collect::<Vec<_>>(),
            )),
            Arc::new(StringArray::from(
                extractions
                    .iter()
                    .map(|f| f.doc_id.as_str())
                    .collect::<Vec<_>>(),
            )),
            Arc::new(StringArray::from(
                extractions
                    .iter()
                    .map(|f| f.filename.as_str())
                    .collect::<Vec<_>>(),
            )),
            Arc::new(StringArray::from(
                extractions
                    .iter()
                    .map(|f| f.field_key.as_str())
                    .collect::<Vec<_>>(),
            )),
            Arc::new(StringArray::from(
                extractions
                    .iter()
                    .map(|f| f.field_label.as_str())
                    .collect::<Vec<_>>(),
            )),
            Arc::new(StringArray::from(
                extractions
                    .iter()
                    .map(|f| f.value_raw.as_str())
                    .collect::<Vec<_>>(),
            )),
            Arc::new(StringArray::from(
                extractions
                    .iter()
                    .map(|f| f.value_normalized.as_str())
                    .collect::<Vec<_>>(),
            )),
            Arc::new(Float64Array::from(
                extractions
                    .iter()
                    .map(|f| f.numeric_value)
                    .collect::<Vec<_>>(),
            )),
            Arc::new(StringArray::from(
                extractions
                    .iter()
                    .map(|f| f.data_type.as_str())
                    .collect::<Vec<_>>(),
            )),
            Arc::new(UInt64Array::from(
                extractions
                    .iter()
                    .map(|f| f.page_number as u64)
                    .collect::<Vec<_>>(),
            )),
            Arc::new(UInt64Array::from(
                extractions
                    .iter()
                    .map(|f| f.char_start as u64)
                    .collect::<Vec<_>>(),
            )),
            Arc::new(UInt64Array::from(
                extractions
                    .iter()
                    .map(|f| f.char_end as u64)
                    .collect::<Vec<_>>(),
            )),
            Arc::new(Float32Array::from(
                extractions.iter().map(|f| f.confidence).collect::<Vec<_>>(),
            )),
            Arc::new(StringArray::from(
                extractions
                    .iter()
                    .map(|f| extraction_origin_str(&f.origin))
                    .collect::<Vec<_>>(),
            )),
            Arc::new(StringArray::from(
                extractions
                    .iter()
                    .map(|f| review_status_str(&f.review_status))
                    .collect::<Vec<_>>(),
            )),
            Arc::new(StringArray::from(
                extractions
                    .iter()
                    .map(|f| f.reviewed_by.as_deref())
                    .collect::<Vec<_>>(),
            )),
            Arc::new(StringArray::from(
                extractions
                    .iter()
                    .map(|f| f.reviewed_at.as_deref())
                    .collect::<Vec<_>>(),
            )),
            Arc::new(StringArray::from(
                extractions
                    .iter()
                    .map(|f| f.conflict_note.as_deref())
                    .collect::<Vec<_>>(),
            )),
        ],
    )
    .map_err(|source| lancedb::Error::Arrow { source })
}

fn build_chunks_batch(chunks: &[DocumentChunk]) -> lancedb::Result<RecordBatch> {
    let cache = embeddings::load_cache();
    let vectors: Vec<Vec<f32>> = chunks
        .iter()
        .map(|c| {
            cache
                .get(&c.chunk_id)
                .filter(|v| !v.is_empty())
                .cloned()
                .unwrap_or_else(|| embeddings::embed_deterministic(&c.text))
        })
        .collect();

    let item_field = Arc::new(Field::new("item", DataType::Float32, true));
    let mut flat_values = Vec::new();
    let mut offsets = Vec::with_capacity(vectors.len() + 1);
    offsets.push(0_i32);
    for vec in &vectors {
        flat_values.extend_from_slice(vec);
        offsets.push(flat_values.len() as i32);
    }

    let embedding_dims = UInt64Array::from(
        vectors.iter().map(|v| v.len() as u64).collect::<Vec<_>>(),
    );
    let embedding_array = ListArray::new(
        item_field.clone(),
        OffsetBuffer::new(offsets.into()),
        Arc::new(Float32Array::from(flat_values)),
        None,
    );

    let schema = Arc::new(Schema::new(vec![
        Field::new("chunk_id", DataType::Utf8, false),
        Field::new("doc_id", DataType::Utf8, false),
        Field::new("filename", DataType::Utf8, false),
        Field::new("page_number", DataType::UInt64, false),
        Field::new("char_start", DataType::UInt64, false),
        Field::new("char_end", DataType::UInt64, false),
        Field::new("text", DataType::Utf8, false),
        Field::new("embedding_dim", DataType::UInt64, false),
        Field::new("embedding", DataType::List(item_field), true),
    ]));

    RecordBatch::try_new(
        schema,
        vec![
            Arc::new(StringArray::from(
                chunks.iter().map(|c| c.chunk_id.as_str()).collect::<Vec<_>>(),
            )),
            Arc::new(StringArray::from(
                chunks.iter().map(|c| c.doc_id.as_str()).collect::<Vec<_>>(),
            )),
            Arc::new(StringArray::from(
                chunks.iter().map(|c| c.filename.as_str()).collect::<Vec<_>>(),
            )),
            Arc::new(UInt64Array::from(
                chunks
                    .iter()
                    .map(|c| c.page_number as u64)
                    .collect::<Vec<_>>(),
            )),
            Arc::new(UInt64Array::from(
                chunks
                    .iter()
                    .map(|c| c.char_start as u64)
                    .collect::<Vec<_>>(),
            )),
            Arc::new(UInt64Array::from(
                chunks
                    .iter()
                    .map(|c| c.char_end as u64)
                    .collect::<Vec<_>>(),
            )),
            Arc::new(StringArray::from(
                chunks.iter().map(|c| c.text.as_str()).collect::<Vec<_>>(),
            )),
            Arc::new(embedding_dims),
            Arc::new(embedding_array),
        ],
    )
    .map_err(|source| lancedb::Error::Arrow { source })
}

fn storage_mode_str(mode: &StorageMode) -> &'static str {
    match mode {
        StorageMode::Inline => "inline",
        StorageMode::UriRef => "uri_ref",
    }
}

fn parse_level_str(level: &ParseLevel) -> &'static str {
    match level {
        ParseLevel::Level1Deterministic => "level1_deterministic",
        ParseLevel::Level2Landmark => "level2_landmark",
    }
}

fn source_status_str(status: &SourceStatus) -> &'static str {
    match status {
        SourceStatus::Indexed => "indexed",
        SourceStatus::ReviewNeeded => "review_needed",
        SourceStatus::Failed => "failed",
    }
}

fn extraction_origin_str(origin: &ExtractionOrigin) -> &'static str {
    match origin {
        ExtractionOrigin::Deterministic => "deterministic",
        ExtractionOrigin::Landmark1 => "landmark1",
        ExtractionOrigin::HumanVerified => "human_verified",
    }
}

fn review_status_str(status: &ReviewStatus) -> &'static str {
    match status {
        ReviewStatus::AutoApproved => "auto_approved",
        ReviewStatus::NeedsReview => "needs_review",
        ReviewStatus::Approved => "approved",
        ReviewStatus::Overridden => "overridden",
    }
}
