use std::path::Path;
use std::sync::{Mutex, PoisonError};

use uuid::Uuid;

use crate::services::json_file::{self, JsonFileError};
use crate::services::parser;
use crate::support::lancelens::{
    DEFAULT_CONFIDENCE_THRESHOLD, ExtractedField, ExtractionOrigin, GridRow, GridSummary, LanceLensDatabase,
    ParseLevel, ReviewStatus, SearchHit, SourceDocument, SourceStatus, StorageMode, WorkspaceSettings,
};

const STORE_PATH: &str = "storage/lancelens/db.json";

pub fn load() -> Result<LanceLensDatabase, JsonFileError> {
    load_from(Path::new(STORE_PATH))
}

/// Applies a change to the latest saved workspace, one change at a time, so none is lost.
/// Do slow work first: every other change waits for this one.
pub fn update<T>(change: impl FnOnce(&mut LanceLensDatabase) -> T) -> Result<(LanceLensDatabase, T), JsonFileError> {
    update_at(Path::new(STORE_PATH), change)
}

pub fn update_at<T>(
    path: &Path,
    change: impl FnOnce(&mut LanceLensDatabase) -> T,
) -> Result<(LanceLensDatabase, T), JsonFileError> {
    static CHANGES: Mutex<()> = Mutex::new(());
    let _one_at_a_time = CHANGES.lock().unwrap_or_else(PoisonError::into_inner);

    let mut db = load_from(path)?;
    let outcome = change(&mut db);
    json_file::write(path, &db)?;
    Ok((db, outcome))
}

/// Sample contracts are only created when there is no workspace yet.
pub fn load_from(path: &Path) -> Result<LanceLensDatabase, JsonFileError> {
    if let Some(mut db) = json_file::read(path)? {
        convert_positions_to_characters(&mut db);
        return Ok(db);
    }
    let seeded = seed_database();
    json_file::write(path, &seeded)?;
    Ok(seeded)
}

fn convert_positions_to_characters(db: &mut LanceLensDatabase) {
    if db.positions_in_characters {
        return;
    }

    for doc in &db.sources {
        let text = &doc.full_text;
        for field in db.extractions.iter_mut().filter(|field| field.doc_id == doc.doc_id) {
            (field.char_start, field.char_end) =
                character_span(text, field.char_start, field.char_end, &field.value_raw).unwrap_or((0, 0));
        }
        for chunk in db.chunks.iter_mut().filter(|chunk| chunk.doc_id == doc.doc_id) {
            if let Some(span) = character_span(text, chunk.char_start, chunk.char_end, &chunk.text) {
                (chunk.char_start, chunk.char_end) = span;
            }
        }
    }
    db.positions_in_characters = true;
}

/// Reads a stored span as characters, then as bytes, and keeps the reading that matches its text.
fn character_span(text: &str, start: usize, end: usize, expected: &str) -> Option<(usize, usize)> {
    let length = end.checked_sub(start)?;
    if text.chars().skip(start).take(length).eq(expected.chars()) {
        return Some((start, end));
    }
    let slice = text.get(start..end)?;
    let from = start + slice.find(expected)?;
    let char_start = parser::char_offset(text, from);
    Some((char_start, char_start + expected.chars().count()))
}

pub async fn sync_to_lance(db: &LanceLensDatabase) {
    if let Err(err) = crate::services::lance::sync_database(db).await {
        tracing::warn!(error = %err, "Failed to sync LanceLens database to LanceDB");
    }
}

pub fn build_grid(db: &LanceLensDatabase) -> (Vec<GridRow>, GridSummary) {
    let mut rows = Vec::new();
    let mut total_value = 0.0_f64;
    let mut value_count = 0_usize;
    let mut auto_renew_count = 0_usize;
    let mut total_fields = 0_usize;
    let mut verified_fields = 0_usize;
    let mut review_queue_count = 0_usize;
    let mut conflict_count = 0_usize;
    let mut inline_count = 0_usize;
    let mut uri_ref_count = 0_usize;

    for doc in &db.sources {
        match doc.storage_mode {
            StorageMode::Inline => inline_count += 1,
            StorageMode::UriRef => uri_ref_count += 1,
        }

        let fields: Vec<&ExtractedField> = db.extractions.iter().filter(|f| f.doc_id == doc.doc_id).collect();

        let pick = |key: &str| fields.iter().find(|f| f.field_key == key).cloned().cloned();

        let vendor = pick("vendor");
        let annual_value = pick("annual_value");
        let renewal_date = pick("renewal_date");
        let auto_renew = pick("auto_renew");
        let liability_cap = pick("liability_cap");
        let payment_terms = pick("payment_terms");

        if let Some(ref f) = annual_value
            && let Some(num) = f.numeric_value
        {
            total_value += num;
            value_count += 1;
        }
        if let Some(ref f) = auto_renew
            && f.value_normalized.eq_ignore_ascii_case("yes")
        {
            auto_renew_count += 1;
        }

        let mut needs_review_count = 0_usize;
        let mut has_conflict = false;
        let mut conf_sum = 0.0_f32;

        for f in &fields {
            total_fields += 1;
            conf_sum += f.confidence;
            if f.review_status == ReviewStatus::NeedsReview {
                needs_review_count += 1;
                review_queue_count += 1;
            } else {
                verified_fields += 1;
            }
            if f.conflict_note.is_some() {
                has_conflict = true;
            }
        }
        if has_conflict {
            conflict_count += 1;
        }

        let avg_confidence = if fields.is_empty() {
            0.0
        } else {
            conf_sum / fields.len() as f32
        };

        rows.push(GridRow {
            doc_id: doc.doc_id.clone(),
            filename: doc.filename.clone(),
            source_type: doc.source_type.clone(),
            storage_mode: doc.storage_mode.clone(),
            parse_level: doc.parse_level.clone(),
            status: doc.status.clone(),
            file_size_bytes: doc.file_size_bytes,
            page_count: doc.page_count,
            updated_at: doc.updated_at.clone(),
            vendor,
            annual_value,
            renewal_date,
            auto_renew,
            liability_cap,
            payment_terms,
            avg_confidence,
            needs_review_count,
            has_conflict,
        });
    }

    let summary = GridSummary {
        total_documents: db.sources.len(),
        total_annual_value: total_value,
        avg_annual_value: if value_count > 0 {
            total_value / value_count as f64
        } else {
            0.0
        },
        auto_renew_count,
        review_queue_count,
        conflict_count,
        verified_percent: if total_fields > 0 {
            (verified_fields as f32 / total_fields as f32) * 100.0
        } else {
            100.0
        },
        inline_count,
        uri_ref_count,
    };

    (rows, summary)
}

pub fn search_chunks(db: &LanceLensDatabase, query: &str, limit: usize) -> Vec<SearchHit> {
    let q = query.trim().to_lowercase();
    if q.is_empty() {
        return Vec::new();
    }
    let terms: Vec<&str> = q.split_whitespace().collect();
    let mut hits = Vec::new();

    for chunk in &db.chunks {
        let lower = chunk.text.to_lowercase();
        let matched = terms.iter().filter(|t| lower.contains(**t)).count();
        if matched > 0 {
            let exact_bonus = if lower.contains(&q) { 0.25 } else { 0.0 };
            let score = ((matched as f32 / terms.len() as f32) * 0.75 + exact_bonus).min(0.99);
            hits.push(SearchHit {
                chunk_id: chunk.chunk_id.clone(),
                doc_id: chunk.doc_id.clone(),
                filename: chunk.filename.clone(),
                page_number: chunk.page_number,
                char_start: chunk.char_start,
                char_end: chunk.char_end,
                snippet: chunk.text.clone(),
                score,
                match_type: "fts_bm25".into(),
            });
        }
    }

    hits.sort_by(|a, b| b.score.total_cmp(&a.score));
    hits.truncate(limit);
    hits
}

pub fn ingest_document(
    db: &mut LanceLensDatabase,
    filename: String,
    source_type: String,
    content: String,
    timestamp: String,
) -> SourceDocument {
    let bytes = content.as_bytes();
    let hash = parser::content_hash(bytes);
    if let Some(existing) = db.sources.iter().find(|s| s.content_hash == hash) {
        return existing.clone();
    }

    let doc_id = format!("doc-{}", &Uuid::new_v4().to_string()[..8]);
    let size = bytes.len() as u64;
    let storage_mode = parser::storage_mode_for(size);
    let page_count = (content.len() / 1600).max(1);

    let extracted = parser::extract_deterministic_fields(&doc_id, &filename, &content, &timestamp);
    let status = if extracted.iter().any(|f| f.review_status == ReviewStatus::NeedsReview) {
        SourceStatus::ReviewNeeded
    } else {
        SourceStatus::Indexed
    };

    let doc = SourceDocument {
        doc_id: doc_id.clone(),
        collection: "saas_contracts".into(),
        filename: filename.clone(),
        source_type,
        external_uri: format!("upload://{filename}"),
        content_hash: hash,
        mime_type: "text/plain".into(),
        file_size_bytes: size,
        page_count,
        storage_mode,
        parse_level: ParseLevel::Level1Deterministic,
        status,
        full_text: content.clone(),
        updated_at: timestamp,
        error_message: None,
    };

    let new_chunks = parser::chunk_text(&doc_id, &filename, &content, 520);
    db.sources.insert(0, doc.clone());
    db.extractions.extend(extracted);
    db.chunks.extend(new_chunks);
    db.table_version += 1;

    doc
}

fn span_for(text: &str, needle: &str) -> (usize, usize) {
    text.find(needle).map_or((0, 0), |start| {
        let char_start = parser::char_offset(text, start);
        (char_start, char_start + needle.chars().count())
    })
}

#[expect(clippy::too_many_arguments)]
fn make_field(
    doc: &SourceDocument,
    key: &str,
    label: &str,
    raw: &str,
    normalized: &str,
    numeric: Option<f64>,
    data_type: &str,
    page: usize,
    confidence: f32,
    origin: ExtractionOrigin,
    review_status: ReviewStatus,
    conflict_note: Option<&str>,
) -> ExtractedField {
    let (char_start, char_end) = span_for(&doc.full_text, raw);
    ExtractedField {
        extraction_id: format!("{}-{key}", doc.doc_id),
        doc_id: doc.doc_id.clone(),
        filename: doc.filename.clone(),
        field_key: key.into(),
        field_label: label.into(),
        value_raw: raw.into(),
        value_normalized: normalized.into(),
        numeric_value: numeric,
        data_type: data_type.into(),
        page_number: page,
        char_start,
        char_end,
        confidence,
        origin,
        review_status: review_status.clone(),
        reviewed_by: (review_status == ReviewStatus::Approved).then(|| "Sarah Chen".into()),
        reviewed_at: (review_status == ReviewStatus::Approved).then(|| "2026-12-17 16:40".into()),
        conflict_note: conflict_note.map(str::to_string),
        review_note: None,
    }
}

fn seed_database() -> LanceLensDatabase {
    let docs = vec![
        SourceDocument {
            doc_id: "doc-acme".into(),
            collection: "saas_contracts".into(),
            filename: "Acme_Cloud_MSA_2026.pdf".into(),
            source_type: "gdrive".into(),
            external_uri: "gdrive://Contracts/2026/Acme_Cloud_MSA_2026.pdf".into(),
            content_hash: parser::content_hash(b"acme-cloud-msa-2026"),
            mime_type: "application/pdf".into(),
            file_size_bytes: 1_842_100,
            page_count: 14,
            storage_mode: StorageMode::Inline,
            parse_level: ParseLevel::Level2Landmark,
            status: SourceStatus::Indexed,
            full_text: "MASTER SERVICES AGREEMENT\n\nThis Agreement is entered into between Acme Cloud Systems, Inc. (\"Vendor\") and Northwind Corp (\"Customer\").\n\nSection 4. Fees & Renewal.\nCustomer shall pay an annual subscription fee of $148,000 billed annually Net 30. The initial term expires on 2027-02-15. Unless written notice is delivered at least 60 days prior, this Agreement shall automatically renew for successive 12-month periods.\n\nSection 9. Limitation of Liability.\nEach party's aggregate liability under this Agreement shall not exceed 2x annual fees paid in the preceding twelve (12) months.".into(),
            updated_at: "2026-12-17 09:15".into(),
            error_message: None,
        },
        SourceDocument {
            doc_id: "doc-meridian".into(),
            collection: "saas_contracts".into(),
            filename: "Meridian_Data_OrderForm.pdf".into(),
            source_type: "gdrive".into(),
            external_uri: "gdrive://Contracts/2026/Meridian_Data_OrderForm.pdf".into(),
            content_hash: parser::content_hash(b"meridian-data-order-form"),
            mime_type: "application/pdf".into(),
            file_size_bytes: 824_500,
            page_count: 6,
            storage_mode: StorageMode::Inline,
            parse_level: ParseLevel::Level2Landmark,
            status: SourceStatus::ReviewNeeded,
            full_text: "ORDER FORM — ENTERPRISE DATA PLATFORM\n\nVendor: Meridian Data Labs\nEffective Date: 2026-01-31\n\nPricing Summary:\nTotal annual commitment: $84,500 (note: Exhibit B addendum references $92,000 including sandbox seats). Payment terms: Net 45.\nRenewal Date: 2027-01-31. Auto-Renewal: Yes, with 30 days opt-out notice.\n\nLiability:\nStandard liability cap is limited to 1x annual fees paid under the applicable Order Form.".into(),
            updated_at: "2026-12-17 11:02".into(),
            error_message: None,
        },
        SourceDocument {
            doc_id: "doc-northstar".into(),
            collection: "saas_contracts".into(),
            filename: "Northstar_Security_DPA.pdf".into(),
            source_type: "upload".into(),
            external_uri: "upload://Northstar_Security_DPA.pdf".into(),
            content_hash: parser::content_hash(b"northstar-security-dpa"),
            mime_type: "application/pdf".into(),
            file_size_bytes: 6_410_200,
            page_count: 28,
            storage_mode: StorageMode::UriRef,
            parse_level: ParseLevel::Level2Landmark,
            status: SourceStatus::Indexed,
            full_text: "SECURITY SUBSCRIPTION & DATA PROCESSING ADDENDUM\n\nProvider: Northstar Security Corp\nAnnual Contract Value: $62,000 paid quarterly in advance (Net 15).\nCurrent Term Ends: 2027-03-31. Renewal Policy: No automatic renewal; requires mutually executed order form.\n\nIndemnification & Liability Cap:\nLiability is capped at 3x annual fees for security breach and confidentiality claims.".into(),
            updated_at: "2026-12-16 14:28".into(),
            error_message: None,
        },
        SourceDocument {
            doc_id: "doc-helion".into(),
            collection: "saas_contracts".into(),
            filename: "Helion_AI_Enterprise_v3.pdf".into(),
            source_type: "gdrive".into(),
            external_uri: "gdrive://Contracts/2026/Helion_AI_Enterprise_v3.pdf".into(),
            content_hash: parser::content_hash(b"helion-ai-enterprise-v3"),
            mime_type: "application/pdf".into(),
            file_size_bytes: 3_115_000,
            page_count: 19,
            storage_mode: StorageMode::Inline,
            parse_level: ParseLevel::Level2Landmark,
            status: SourceStatus::ReviewNeeded,
            full_text: "ENTERPRISE LICENSE AGREEMENT\n\nSupplier: Helion AI Technologies\nAnnual License Fee: $215,000 invoiced annually Net 60.\nExpiration & Renewal: 2027-01-20. Automatically renews for one year at then-current list price unless cancelled 90 days prior.\n\nLiability Cap:\nTotal liability of Helion AI shall not exceed 0.5x annual fees paid in the prior 6 months (below standard 1x corporate policy).".into(),
            updated_at: "2026-12-18 08:12".into(),
            error_message: None,
        },
        SourceDocument {
            doc_id: "doc-harbor".into(),
            collection: "saas_contracts".into(),
            filename: "Harbor_Logistics_Pilot.md".into(),
            source_type: "local".into(),
            external_uri: "local://sample_docs/Harbor_Logistics_Pilot.md".into(),
            content_hash: parser::content_hash(b"harbor-logistics-pilot"),
            mime_type: "text/markdown".into(),
            file_size_bytes: 41_200,
            page_count: 3,
            storage_mode: StorageMode::Inline,
            parse_level: ParseLevel::Level1Deterministic,
            status: SourceStatus::Indexed,
            full_text: "# Harbor Logistics Pilot Agreement\n\nVendor: Harbor Logistics Software\nAnnualized Value: $28,000 billed monthly Net 30.\nTerm End / Renewal Date: 2027-05-01. Auto-Renew: No (converts only after written approval).\nLiability Cap: 1x annual fees.".into(),
            updated_at: "2026-12-18 09:44".into(),
            error_message: None,
        },
    ];

    let mut extractions = Vec::new();
    let mut chunks = Vec::new();

    for doc in &docs {
        chunks.extend(parser::chunk_text(&doc.doc_id, &doc.filename, &doc.full_text, 420));
    }

    // Acme
    extractions.extend([
        make_field(
            &docs[0],
            "vendor",
            "Vendor",
            "Acme Cloud Systems, Inc.",
            "Acme Cloud Systems",
            None,
            "string",
            1,
            0.99,
            ExtractionOrigin::Landmark1,
            ReviewStatus::AutoApproved,
            None,
        ),
        make_field(
            &docs[0],
            "annual_value",
            "Annual Value",
            "$148,000",
            "$148,000",
            Some(148000.0),
            "currency",
            1,
            0.98,
            ExtractionOrigin::Landmark1,
            ReviewStatus::AutoApproved,
            None,
        ),
        make_field(
            &docs[0],
            "renewal_date",
            "Renewal Date",
            "2027-02-15",
            "2027-02-15",
            None,
            "date",
            1,
            0.97,
            ExtractionOrigin::Landmark1,
            ReviewStatus::AutoApproved,
            None,
        ),
        make_field(
            &docs[0],
            "auto_renew",
            "Auto-Renew",
            "automatically renew",
            "Yes",
            None,
            "bool",
            1,
            0.96,
            ExtractionOrigin::Landmark1,
            ReviewStatus::AutoApproved,
            None,
        ),
        make_field(
            &docs[0],
            "liability_cap",
            "Liability Cap",
            "2x annual fees",
            "2x annual fees",
            None,
            "string",
            2,
            0.95,
            ExtractionOrigin::Landmark1,
            ReviewStatus::AutoApproved,
            None,
        ),
        make_field(
            &docs[0],
            "payment_terms",
            "Payment Terms",
            "Net 30",
            "Net 30",
            None,
            "string",
            1,
            0.99,
            ExtractionOrigin::Landmark1,
            ReviewStatus::AutoApproved,
            None,
        ),
    ]);

    // Meridian — conflict on annual_value
    extractions.extend([
        make_field(
            &docs[1],
            "vendor",
            "Vendor",
            "Meridian Data Labs",
            "Meridian Data Labs",
            None,
            "string",
            1,
            0.98,
            ExtractionOrigin::Landmark1,
            ReviewStatus::AutoApproved,
            None,
        ),
        make_field(
            &docs[1],
            "annual_value",
            "Annual Value",
            "$84,500",
            "$84,500",
            Some(84500.0),
            "currency",
            1,
            0.68,
            ExtractionOrigin::Landmark1,
            ReviewStatus::NeedsReview,
            Some("Conflict: Exhibit B addendum references $92,000 including sandbox seats."),
        ),
        make_field(
            &docs[1],
            "renewal_date",
            "Renewal Date",
            "2027-01-31",
            "2027-01-31",
            None,
            "date",
            1,
            0.95,
            ExtractionOrigin::Landmark1,
            ReviewStatus::AutoApproved,
            None,
        ),
        make_field(
            &docs[1],
            "auto_renew",
            "Auto-Renew",
            "Auto-Renewal: Yes",
            "Yes",
            None,
            "bool",
            1,
            0.94,
            ExtractionOrigin::Landmark1,
            ReviewStatus::AutoApproved,
            None,
        ),
        make_field(
            &docs[1],
            "liability_cap",
            "Liability Cap",
            "1x annual fees",
            "1x annual fees",
            None,
            "string",
            1,
            0.92,
            ExtractionOrigin::Landmark1,
            ReviewStatus::AutoApproved,
            None,
        ),
        make_field(
            &docs[1],
            "payment_terms",
            "Payment Terms",
            "Net 45",
            "Net 45",
            None,
            "string",
            1,
            0.97,
            ExtractionOrigin::Landmark1,
            ReviewStatus::AutoApproved,
            None,
        ),
    ]);

    // Northstar — URI_REF (>5MB) + Human Verified
    extractions.extend([
        make_field(
            &docs[2],
            "vendor",
            "Vendor",
            "Northstar Security Corp",
            "Northstar Security",
            None,
            "string",
            1,
            0.99,
            ExtractionOrigin::Landmark1,
            ReviewStatus::AutoApproved,
            None,
        ),
        make_field(
            &docs[2],
            "annual_value",
            "Annual Value",
            "$62,000",
            "$62,000",
            Some(62000.0),
            "currency",
            1,
            0.99,
            ExtractionOrigin::HumanVerified,
            ReviewStatus::Approved,
            None,
        ),
        make_field(
            &docs[2],
            "renewal_date",
            "Renewal Date",
            "2027-03-31",
            "2027-03-31",
            None,
            "date",
            1,
            0.97,
            ExtractionOrigin::Landmark1,
            ReviewStatus::AutoApproved,
            None,
        ),
        make_field(
            &docs[2],
            "auto_renew",
            "Auto-Renew",
            "No automatic renewal",
            "No",
            None,
            "bool",
            1,
            0.96,
            ExtractionOrigin::Landmark1,
            ReviewStatus::AutoApproved,
            None,
        ),
        make_field(
            &docs[2],
            "liability_cap",
            "Liability Cap",
            "3x annual fees",
            "3x annual fees",
            None,
            "string",
            2,
            0.95,
            ExtractionOrigin::Landmark1,
            ReviewStatus::AutoApproved,
            None,
        ),
        make_field(
            &docs[2],
            "payment_terms",
            "Payment Terms",
            "Net 15",
            "Net 15",
            None,
            "string",
            1,
            0.98,
            ExtractionOrigin::Landmark1,
            ReviewStatus::AutoApproved,
            None,
        ),
    ]);

    // Helion — policy violation (0.5x liability cap)
    extractions.extend([
        make_field(
            &docs[3],
            "vendor",
            "Vendor",
            "Helion AI Technologies",
            "Helion AI",
            None,
            "string",
            1,
            0.99,
            ExtractionOrigin::Landmark1,
            ReviewStatus::AutoApproved,
            None,
        ),
        make_field(
            &docs[3],
            "annual_value",
            "Annual Value",
            "$215,000",
            "$215,000",
            Some(215000.0),
            "currency",
            1,
            0.97,
            ExtractionOrigin::Landmark1,
            ReviewStatus::AutoApproved,
            None,
        ),
        make_field(
            &docs[3],
            "renewal_date",
            "Renewal Date",
            "2027-01-20",
            "2027-01-20",
            None,
            "date",
            1,
            0.96,
            ExtractionOrigin::Landmark1,
            ReviewStatus::AutoApproved,
            None,
        ),
        make_field(
            &docs[3],
            "auto_renew",
            "Auto-Renew",
            "Automatically renews",
            "Yes",
            None,
            "bool",
            1,
            0.95,
            ExtractionOrigin::Landmark1,
            ReviewStatus::AutoApproved,
            None,
        ),
        make_field(
            &docs[3],
            "liability_cap",
            "Liability Cap",
            "0.5x annual fees",
            "0.5x annual fees",
            None,
            "string",
            2,
            0.74,
            ExtractionOrigin::Landmark1,
            ReviewStatus::NeedsReview,
            Some("Policy alert: below corporate minimum 1x annual fees cap."),
        ),
        make_field(
            &docs[3],
            "payment_terms",
            "Payment Terms",
            "Net 60",
            "Net 60",
            None,
            "string",
            1,
            0.94,
            ExtractionOrigin::Landmark1,
            ReviewStatus::AutoApproved,
            None,
        ),
    ]);

    // Harbor — Level 1 Deterministic
    extractions.extend([
        make_field(
            &docs[4],
            "vendor",
            "Vendor",
            "Harbor Logistics Software",
            "Harbor Logistics",
            None,
            "string",
            1,
            0.92,
            ExtractionOrigin::Deterministic,
            ReviewStatus::AutoApproved,
            None,
        ),
        make_field(
            &docs[4],
            "annual_value",
            "Annual Value",
            "$28,000",
            "$28,000",
            Some(28000.0),
            "currency",
            1,
            0.91,
            ExtractionOrigin::Deterministic,
            ReviewStatus::AutoApproved,
            None,
        ),
        make_field(
            &docs[4],
            "renewal_date",
            "Renewal Date",
            "2027-05-01",
            "2027-05-01",
            None,
            "date",
            1,
            0.90,
            ExtractionOrigin::Deterministic,
            ReviewStatus::AutoApproved,
            None,
        ),
        make_field(
            &docs[4],
            "auto_renew",
            "Auto-Renew",
            "Auto-Renew: No",
            "No",
            None,
            "bool",
            1,
            0.93,
            ExtractionOrigin::Deterministic,
            ReviewStatus::AutoApproved,
            None,
        ),
        make_field(
            &docs[4],
            "liability_cap",
            "Liability Cap",
            "1x annual fees",
            "1x annual fees",
            None,
            "string",
            1,
            0.89,
            ExtractionOrigin::Deterministic,
            ReviewStatus::AutoApproved,
            None,
        ),
        make_field(
            &docs[4],
            "payment_terms",
            "Payment Terms",
            "Net 30",
            "Net 30",
            None,
            "string",
            1,
            0.92,
            ExtractionOrigin::Deterministic,
            ReviewStatus::AutoApproved,
            None,
        ),
    ]);

    LanceLensDatabase {
        sources: docs,
        extractions,
        chunks,
        settings: WorkspaceSettings {
            landbase_configured: false,
            extraction_mode: "level2_landmark_ready".into(),
            embedding_provider: "local_ollama".into(),
            synthesis_provider: "local_ollama".into(),
            confidence_threshold: DEFAULT_CONFIDENCE_THRESHOLD,
            inline_max_mb: 5,
            privacy_mode: "local_only".into(),
            gdrive_connected: true,
            gdrive_folder: "/Contracts/2026".into(),
        },
        table_version: 14,
        positions_in_characters: true,
    }
}
