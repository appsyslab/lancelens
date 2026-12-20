use std::collections::HashSet;

use serde::{Deserialize, Serialize};

use crate::services::{embeddings, store};
use crate::support::lancelens::{GridRow, LanceLensDatabase, ReviewStatus};

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum AskMode {
    Auto,
    Deterministic,
    Hybrid,
}

impl AskMode {
    pub fn parse(raw: &str) -> Self {
        match raw.trim().to_ascii_lowercase().as_str() {
            "deterministic" => Self::Deterministic,
            "hybrid" => Self::Hybrid,
            _ => Self::Auto,
        }
    }

    pub fn as_str(&self) -> &'static str {
        match self {
            Self::Auto => "auto",
            Self::Deterministic => "deterministic",
            Self::Hybrid => "hybrid",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AskCitation {
    pub chunk_id: String,
    pub doc_id: String,
    pub filename: String,
    pub page_number: usize,
    pub char_start: usize,
    pub char_end: usize,
    pub snippet: String,
    pub bm25_score: f32,
    pub vector_sim_est: f32,
    pub combined_rrf: f32,
    pub match_type: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AskRowEvidence {
    pub doc_id: String,
    pub filename: String,
    pub vendor: String,
    pub field_key: String,
    pub field_label: String,
    pub value_display: String,
    pub numeric_value: Option<f64>,
    pub page_number: usize,
    pub char_start: usize,
    pub char_end: usize,
    pub note: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AskResponse {
    pub query: String,
    pub requested_mode: AskMode,
    pub resolved_mode: AskMode,
    pub engine: String,
    #[serde(default)]
    pub embedding_provider: String,
    pub routing_reason: String,
    pub answer: String,
    pub sql_equivalent: Option<String>,
    pub metric_value: Option<String>,
    pub row_evidence: Vec<AskRowEvidence>,
    pub citations: Vec<AskCitation>,
}

pub fn starter_prompts() -> Vec<String> {
    vec![
        "What is the total annual contract spend across all vendors?".into(),
        "How many contracts auto-renew and what are their renewal dates?".into(),
        "Which extractions have conflicts or need analyst review?".into(),
        "Compare liability cap clauses and policy alerts".into(),
        "What are the payment terms and billing schedules for Acme and Northstar?".into(),
    ]
}

const DETERMINISTIC_KEYWORDS: &[&str] = &[
    "total",
    "sum",
    "average",
    "avg",
    "how many",
    "count",
    "auto-renew",
    "renew",
    "conflict",
    "review",
    "spend",
    "value",
    "liability",
];

fn detect_deterministic_keyword(query_lower: &str) -> Option<&'static str> {
    DETERMINISTIC_KEYWORDS
        .iter()
        .copied()
        .find(|kw| query_lower.contains(kw))
}

pub fn answer_question(db: &LanceLensDatabase, query: &str, mode: &str) -> AskResponse {
    let trimmed = query.trim();
    let lower = trimmed.to_lowercase();
    let requested_mode = AskMode::parse(mode);
    let matched_kw = detect_deterministic_keyword(&lower);

    let (resolved_mode, routing_reason) = match requested_mode {
        AskMode::Deterministic => (
            AskMode::Deterministic,
            "Analyst forced Deterministic Code mode (0% LLM math).".to_string(),
        ),
        AskMode::Hybrid => (
            AskMode::Hybrid,
            "Analyst forced Hybrid Retrieval (BM25 + Semantic RRF).".to_string(),
        ),
        AskMode::Auto => {
            if let Some(kw) = matched_kw {
                (
                    AskMode::Deterministic,
                    format!(
                        "Auto-router matched quantitative/structured keyword \"{kw}\" → executed pure Rust math over extractions.lance."
                    ),
                )
            } else {
                (
                    AskMode::Hybrid,
                    "No aggregation intent detected → executed Hybrid Retrieval (BM25 + vector similarity RRF) over chunk spans."
                        .to_string(),
                )
            }
        }
    };

    match resolved_mode {
        AskMode::Deterministic => {
            run_deterministic(db, trimmed, &lower, requested_mode, routing_reason)
        }
        AskMode::Hybrid | AskMode::Auto => {
            run_hybrid(db, trimmed, requested_mode, routing_reason)
        }
    }
}

fn run_deterministic(
    db: &LanceLensDatabase,
    query: &str,
    lower: &str,
    requested_mode: AskMode,
    routing_reason: String,
) -> AskResponse {
    let (rows, summary) = store::build_grid(db);

    if lower.contains("conflict") || lower.contains("review") {
        let mut evidence = Vec::new();
        for doc in &db.extractions {
            if doc.review_status == ReviewStatus::NeedsReview || doc.conflict_note.is_some() {
                let vendor = vendor_name(&rows, &doc.doc_id);
                evidence.push(AskRowEvidence {
                    doc_id: doc.doc_id.clone(),
                    filename: doc.filename.clone(),
                    vendor,
                    field_key: doc.field_key.clone(),
                    field_label: doc.field_label.clone(),
                    value_display: doc.value_normalized.clone(),
                    numeric_value: doc.numeric_value,
                    page_number: doc.page_number,
                    char_start: doc.char_start,
                    char_end: doc.char_end,
                    note: doc.conflict_note.clone(),
                });
            }
        }

        let count = evidence.len();
        let answer = if count == 0 {
            "All extracted fields are verified with zero open conflicts or review flags.".into()
        } else {
            let names: Vec<String> = evidence
                .iter()
                .map(|e| format!("{} ({})", e.vendor, e.field_label))
                .collect();
            format!(
                "Found {count} extracted field(s) requiring review or flagged with a conflict: {}.",
                names.join(", ")
            )
        };

        return AskResponse {
            query: query.to_string(),
            requested_mode,
            resolved_mode: AskMode::Deterministic,
            engine: "deterministic_code".into(),
            embedding_provider: "none".into(),
            routing_reason,
            answer,
            sql_equivalent: Some(
                "SELECT doc_id, field_key, value_normalized, conflict_note FROM extractions.lance WHERE review_status = 'needs_review' OR conflict_note IS NOT NULL"
                    .into(),
            ),
            metric_value: Some(format!("{count} flagged")),
            row_evidence: evidence,
            citations: Vec::new(),
        };
    }

    if lower.contains("liability") {
        let evidence: Vec<AskRowEvidence> = rows
            .iter()
            .filter_map(|row| {
                let field = row.liability_cap.as_ref()?;
                Some(AskRowEvidence {
                    doc_id: row.doc_id.clone(),
                    filename: row.filename.clone(),
                    vendor: vendor_from_row(row),
                    field_key: field.field_key.clone(),
                    field_label: field.field_label.clone(),
                    value_display: field.value_normalized.clone(),
                    numeric_value: field.numeric_value,
                    page_number: field.page_number,
                    char_start: field.char_start,
                    char_end: field.char_end,
                    note: field.conflict_note.clone(),
                })
            })
            .collect();

        let flagged = evidence.iter().filter(|e| e.note.is_some()).count();
        let answer = format!(
            "Audited liability caps across {} contract(s). {} contract(s) carry a policy alert or review note.",
            evidence.len(),
            flagged
        );

        return AskResponse {
            query: query.to_string(),
            requested_mode,
            resolved_mode: AskMode::Deterministic,
            engine: "deterministic_code".into(),
            embedding_provider: "none".into(),
            routing_reason,
            answer,
            sql_equivalent: Some(
                "SELECT doc_id, value_normalized AS liability_cap, conflict_note FROM extractions.lance WHERE field_key = 'liability_cap'"
                    .into(),
            ),
            metric_value: Some(format!("{} caps ({} alert)", evidence.len(), flagged)),
            row_evidence: evidence,
            citations: Vec::new(),
        };
    }

    if lower.contains("auto-renew") || lower.contains("auto renew") || lower.contains("renew") {
        let evidence: Vec<AskRowEvidence> = rows
            .iter()
            .filter_map(|row| {
                let field = row.auto_renew.as_ref()?;
                if !field.value_normalized.eq_ignore_ascii_case("yes") {
                    return None;
                }
                let renewal = row
                    .renewal_date
                    .as_ref()
                    .map(|r| r.value_normalized.as_str())
                    .unwrap_or("unspecified");
                Some(AskRowEvidence {
                    doc_id: row.doc_id.clone(),
                    filename: row.filename.clone(),
                    vendor: vendor_from_row(row),
                    field_key: field.field_key.clone(),
                    field_label: field.field_label.clone(),
                    value_display: format!("Yes · renews {renewal}"),
                    numeric_value: None,
                    page_number: field.page_number,
                    char_start: field.char_start,
                    char_end: field.char_end,
                    note: field.conflict_note.clone(),
                })
            })
            .collect();

        let vendors: Vec<&str> = evidence.iter().map(|e| e.vendor.as_str()).collect();
        let answer = format!(
            "{} of {} contracts are set to auto-renew: {}.",
            summary.auto_renew_count,
            summary.total_documents,
            if vendors.is_empty() {
                "none".into()
            } else {
                vendors.join(", ")
            }
        );

        return AskResponse {
            query: query.to_string(),
            requested_mode,
            resolved_mode: AskMode::Deterministic,
            engine: "deterministic_code".into(),
            embedding_provider: "none".into(),
            routing_reason,
            answer,
            sql_equivalent: Some(
                "SELECT doc_id, vendor, renewal_date FROM extractions.lance WHERE field_key = 'auto_renew' AND LOWER(value_normalized) = 'yes'"
                    .into(),
            ),
            metric_value: Some(format!(
                "{} / {} contracts",
                summary.auto_renew_count, summary.total_documents
            )),
            row_evidence: evidence,
            citations: Vec::new(),
        };
    }

    if lower.contains("average") || lower.contains("avg") {
        let evidence = annual_value_evidence(&rows);
        let avg_str = format_usd(summary.avg_annual_value);
        let answer = format!(
            "Average annual contract value is {avg_str} across {} valued contract(s) (total {}).",
            evidence.len(),
            format_usd(summary.total_annual_value)
        );

        return AskResponse {
            query: query.to_string(),
            requested_mode,
            resolved_mode: AskMode::Deterministic,
            engine: "deterministic_code".into(),
            embedding_provider: "none".into(),
            routing_reason,
            answer,
            sql_equivalent: Some(
                "SELECT AVG(numeric_value) FROM extractions.lance WHERE field_key = 'annual_value'"
                    .into(),
            ),
            metric_value: Some(avg_str),
            row_evidence: evidence,
            citations: Vec::new(),
        };
    }

    if (lower.contains("how many") || lower.contains("count"))
        && !lower.contains("spend")
        && !lower.contains("value")
    {
        let evidence: Vec<AskRowEvidence> = rows
            .iter()
            .filter_map(|row| {
                let field = row
                    .vendor
                    .as_ref()
                    .or(row.annual_value.as_ref())
                    .or(row.renewal_date.as_ref())?;
                let val = row
                    .annual_value
                    .as_ref()
                    .map(|v| v.value_normalized.clone())
                    .unwrap_or_else(|| "Indexed".into());
                Some(AskRowEvidence {
                    doc_id: row.doc_id.clone(),
                    filename: row.filename.clone(),
                    vendor: vendor_from_row(row),
                    field_key: field.field_key.clone(),
                    field_label: "Contract".into(),
                    value_display: val,
                    numeric_value: row.annual_value.as_ref().and_then(|v| v.numeric_value),
                    page_number: field.page_number,
                    char_start: field.char_start,
                    char_end: field.char_end,
                    note: None,
                })
            })
            .collect();

        let answer = format!(
            "There are {} contract document(s) indexed in saas_contracts ({} inline, {} uri_ref).",
            summary.total_documents, summary.inline_count, summary.uri_ref_count
        );

        return AskResponse {
            query: query.to_string(),
            requested_mode,
            resolved_mode: AskMode::Deterministic,
            engine: "deterministic_code".into(),
            embedding_provider: "none".into(),
            routing_reason,
            answer,
            sql_equivalent: Some(
                "SELECT COUNT(DISTINCT doc_id) FROM sources.lance WHERE collection = 'saas_contracts'"
                    .into(),
            ),
            metric_value: Some(format!("{} documents", summary.total_documents)),
            row_evidence: evidence,
            citations: Vec::new(),
        };
    }

    // Default deterministic aggregation: total annual contract value
    let evidence = annual_value_evidence(&rows);
    let total_str = format_usd(summary.total_annual_value);
    let avg_str = format_usd(summary.avg_annual_value);
    let answer = format!(
        "Total annual contract value is {total_str} across {} valued contract(s) (average {avg_str}/contract; {} auto-renewing).",
        evidence.len(),
        summary.auto_renew_count
    );

    AskResponse {
        query: query.to_string(),
        requested_mode,
        resolved_mode: AskMode::Deterministic,
        engine: "deterministic_code".into(),
        embedding_provider: "none".into(),
        routing_reason,
        answer,
        sql_equivalent: Some(
            "SELECT SUM(numeric_value) FROM extractions.lance WHERE field_key = 'annual_value'"
                .into(),
        ),
        metric_value: Some(total_str),
        row_evidence: evidence,
        citations: Vec::new(),
    }
}

fn run_hybrid(
    db: &LanceLensDatabase,
    query: &str,
    requested_mode: AskMode,
    routing_reason: String,
) -> AskResponse {
    let hits = store::search_chunks(db, query, 6);
    let cache = embeddings::load_cache();
    let query_vec = embeddings::embed_deterministic(query);

    if hits.is_empty() {
        return AskResponse {
            query: query.to_string(),
            requested_mode,
            resolved_mode: AskMode::Hybrid,
            engine: "hybrid_rrf".into(),
            embedding_provider: "lexical_hash_fallback".into(),
            routing_reason,
            answer: format!(
                "No grounded document spans matched \"{query}\". Try searching by vendor, payment terms, liability cap, renewal notice, or switch to Auto Router."
            ),
            sql_equivalent: None,
            metric_value: Some("0 hits".into()),
            row_evidence: Vec::new(),
            citations: Vec::new(),
        };
    }

    let mut used_cached_embedding = false;
    let scored: Vec<(AskCitation, f32)> = hits
        .into_iter()
        .map(|hit| {
            let bm25_score = hit.score.clamp(0.0, 0.99);
            let vector_sim_est = match cache.get(&hit.chunk_id) {
                Some(cached) if cached.len() == query_vec.len() => {
                    used_cached_embedding = true;
                    embeddings::cosine_similarity(&query_vec, cached)
                }
                _ => {
                    let chunk_vec = embeddings::embed_deterministic(&hit.snippet);
                    embeddings::cosine_similarity(&query_vec, &chunk_vec)
                }
            };
            (
                AskCitation {
                    chunk_id: hit.chunk_id,
                    doc_id: hit.doc_id,
                    filename: hit.filename,
                    page_number: hit.page_number,
                    char_start: hit.char_start,
                    char_end: hit.char_end,
                    snippet: hit.snippet,
                    bm25_score,
                    vector_sim_est,
                    combined_rrf: 0.0,
                    match_type: "hybrid_rrf".into(),
                },
                vector_sim_est,
            )
        })
        .collect();

    let embedding_provider = if used_cached_embedding {
        match db.settings.embedding_provider.as_str() {
            "local_ollama" | "openai" | "voyage" => db.settings.embedding_provider.clone(),
            _ => "lexical_hash_fallback".into(),
        }
    } else {
        "lexical_hash_fallback".into()
    };

    // Rank indices for Reciprocal Rank Fusion (k = 60).
    let mut bm25_order: Vec<usize> = (0..scored.len()).collect();
    bm25_order.sort_by(|&a, &b| scored[b].0.bm25_score.total_cmp(&scored[a].0.bm25_score));

    let mut vec_order: Vec<usize> = (0..scored.len()).collect();
    vec_order.sort_by(|&a, &b| scored[b].1.total_cmp(&scored[a].1));

    let mut bm25_ranks = vec![0_usize; scored.len()];
    for (rank, idx) in bm25_order.into_iter().enumerate() {
        bm25_ranks[idx] = rank + 1;
    }

    let mut vec_ranks = vec![0_usize; scored.len()];
    for (rank, idx) in vec_order.into_iter().enumerate() {
        vec_ranks[idx] = rank + 1;
    }

    // Max theoretical RRF for k=60 when rank=1 in both lists is 2/61.
    let max_rrf = 2.0_f32 / 61.0_f32;
    let mut citations: Vec<AskCitation> = scored
        .into_iter()
        .enumerate()
        .map(|(i, (mut c, _))| {
            let rrf_raw = (1.0 / (60.0 + bm25_ranks[i] as f32))
                + (1.0 / (60.0 + vec_ranks[i] as f32));
            let normalized = (rrf_raw / max_rrf).clamp(0.0, 0.99);
            c.combined_rrf = (normalized * 100.0).round() / 100.0;
            c
        })
        .collect();

    citations.sort_by(|a, b| b.combined_rrf.total_cmp(&a.combined_rrf));

    let distinct_docs: HashSet<&str> = citations.iter().map(|c| c.doc_id.as_str()).collect();
    let excerpt_parts: Vec<String> = citations
        .iter()
        .take(2)
        .map(|c| {
            let clean = c.snippet.replace('\n', " ");
            let preview = if clean.chars().count() > 160 {
                let head: String = clean.chars().take(160).collect();
                format!("{head}...")
            } else {
                clean
            };
            format!("[{} p.{}] \"{}\"", c.filename, c.page_number, preview)
        })
        .collect();

    let answer = format!(
        "Retrieved {} grounded span(s) across {} document(s). Top excerpts: {}",
        citations.len(),
        distinct_docs.len(),
        excerpt_parts.join(" · ")
    );

    AskResponse {
        query: query.to_string(),
        requested_mode,
        resolved_mode: AskMode::Hybrid,
        engine: "hybrid_rrf".into(),
        embedding_provider,
        routing_reason,
        answer,
        sql_equivalent: None,
        metric_value: Some(format!("{} spans", citations.len())),
        row_evidence: Vec::new(),
        citations,
    }
}

fn annual_value_evidence(rows: &[GridRow]) -> Vec<AskRowEvidence> {
    let mut evidence: Vec<AskRowEvidence> = rows
        .iter()
        .filter_map(|row| {
            let field = row.annual_value.as_ref()?;
            Some(AskRowEvidence {
                doc_id: row.doc_id.clone(),
                filename: row.filename.clone(),
                vendor: vendor_from_row(row),
                field_key: field.field_key.clone(),
                field_label: field.field_label.clone(),
                value_display: field.value_normalized.clone(),
                numeric_value: field.numeric_value,
                page_number: field.page_number,
                char_start: field.char_start,
                char_end: field.char_end,
                note: field.conflict_note.clone(),
            })
        })
        .collect();

    evidence.sort_by(|a, b| {
        b.numeric_value
            .unwrap_or(0.0)
            .total_cmp(&a.numeric_value.unwrap_or(0.0))
    });
    evidence
}

fn vendor_from_row(row: &GridRow) -> String {
    row.vendor
        .as_ref()
        .map(|v| v.value_normalized.clone())
        .unwrap_or_else(|| row.filename.clone())
}

fn vendor_name(rows: &[GridRow], doc_id: &str) -> String {
    rows.iter()
        .find(|r| r.doc_id == doc_id)
        .map(vendor_from_row)
        .unwrap_or_else(|| doc_id.to_string())
}

fn format_usd(amount: f64) -> String {
    let rounded = amount.round() as i64;
    let abs = rounded.abs();
    let digits = abs.to_string();
    let mut out = String::with_capacity(digits.len() + digits.len() / 3 + 2);
    if rounded < 0 {
        out.push('-');
    }
    out.push('$');
    for (idx, ch) in digits.chars().enumerate() {
        if idx > 0 && (digits.len() - idx).is_multiple_of(3) {
            out.push(',');
        }
        out.push(ch);
    }
    out
}
