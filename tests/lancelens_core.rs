use app::services::{alerts, ask, embeddings, file_extract, gdrive, landmark, parser};
use app::support::lancelens::{
    DEFAULT_CONFIDENCE_THRESHOLD, DocumentChunk, ExtractedField, ExtractionOrigin, INLINE_MAX_BYTES, LanceLensDatabase,
    ParseLevel, ReviewStatus, SourceDocument, SourceStatus, StorageMode, WorkspaceSettings,
};

fn make_doc(doc_id: &str, filename: &str, text: &str, size_bytes: u64) -> SourceDocument {
    SourceDocument {
        doc_id: doc_id.into(),
        collection: "saas_contracts".into(),
        filename: filename.into(),
        source_type: "local".into(),
        external_uri: format!("local://{filename}"),
        content_hash: parser::content_hash(text.as_bytes()),
        mime_type: "text/plain".into(),
        file_size_bytes: size_bytes,
        page_count: 1,
        storage_mode: parser::storage_mode_for(size_bytes),
        parse_level: ParseLevel::Level1Deterministic,
        status: SourceStatus::Indexed,
        full_text: text.into(),
        updated_at: "2026-12-20 10:00".into(),
        error_message: None,
    }
}

#[expect(clippy::too_many_arguments)]
fn make_field(
    doc: &SourceDocument,
    key: &str,
    label: &str,
    raw: &str,
    normalized: &str,
    numeric_value: Option<f64>,
    data_type: &str,
    confidence: f32,
    origin: ExtractionOrigin,
    review_status: ReviewStatus,
    conflict_note: Option<&str>,
) -> ExtractedField {
    ExtractedField {
        extraction_id: format!("{}-{key}", doc.doc_id),
        doc_id: doc.doc_id.clone(),
        filename: doc.filename.clone(),
        field_key: key.into(),
        field_label: label.into(),
        value_raw: raw.into(),
        value_normalized: normalized.into(),
        numeric_value,
        data_type: data_type.into(),
        page_number: 1,
        char_start: 0,
        char_end: raw.len(),
        confidence,
        origin,
        review_status,
        reviewed_by: None,
        reviewed_at: None,
        conflict_note: conflict_note.map(str::to_string),
        review_note: None,
    }
}

fn sample_db() -> LanceLensDatabase {
    let acme_text = "MASTER SERVICES AGREEMENT\n\nVendor: Acme Cloud Systems, Inc.\nAnnual fee: $148,000 billed annually Net 30.\nRenewal Date: 2027-02-15. Automatically renew unless 60 days prior notice.\nLiability Cap: 2x annual fees.";
    let helion_text = "ENTERPRISE LICENSE\n\nSupplier: Helion AI Technologies\nAnnual fee: $215,000 invoiced annually Net 60.\nRenewal Date: 2027-01-20. Automatically renews.\nLiability Cap: 0.5x annual fees (below standard 1x policy).";

    let doc_acme = make_doc("doc-acme", "Acme_MSA.pdf", acme_text, 1_200_000);
    let doc_helion = make_doc("doc-helion", "Helion_MSA.pdf", helion_text, 6_000_000);

    let mut chunks: Vec<DocumentChunk> = Vec::new();
    chunks.extend(parser::chunk_text(
        &doc_acme.doc_id,
        &doc_acme.filename,
        &doc_acme.full_text,
        240,
    ));
    chunks.extend(parser::chunk_text(
        &doc_helion.doc_id,
        &doc_helion.filename,
        &doc_helion.full_text,
        240,
    ));

    let extractions = vec![
        make_field(
            &doc_acme,
            "vendor",
            "Vendor",
            "Acme Cloud Systems, Inc.",
            "Acme Cloud Systems",
            None,
            "string",
            0.99,
            ExtractionOrigin::Landmark1,
            ReviewStatus::AutoApproved,
            None,
        ),
        make_field(
            &doc_acme,
            "annual_value",
            "Annual Value",
            "$148,000",
            "$148,000",
            Some(148_000.0),
            "currency",
            0.99,
            ExtractionOrigin::HumanVerified,
            ReviewStatus::Approved,
            None,
        ),
        make_field(
            &doc_acme,
            "renewal_date",
            "Renewal Date",
            "2027-02-15",
            "2027-02-15",
            None,
            "date",
            0.96,
            ExtractionOrigin::Landmark1,
            ReviewStatus::AutoApproved,
            None,
        ),
        make_field(
            &doc_acme,
            "auto_renew",
            "Auto-Renew",
            "Automatically renew",
            "Yes",
            None,
            "bool",
            0.95,
            ExtractionOrigin::Landmark1,
            ReviewStatus::AutoApproved,
            None,
        ),
        make_field(
            &doc_acme,
            "liability_cap",
            "Liability Cap",
            "2x annual fees",
            "2x annual fees",
            None,
            "string",
            0.94,
            ExtractionOrigin::Landmark1,
            ReviewStatus::AutoApproved,
            None,
        ),
        make_field(
            &doc_acme,
            "payment_terms",
            "Payment Terms",
            "Net 30",
            "Net 30",
            None,
            "string",
            0.95,
            ExtractionOrigin::Landmark1,
            ReviewStatus::AutoApproved,
            None,
        ),
        make_field(
            &doc_helion,
            "vendor",
            "Vendor",
            "Helion AI Technologies",
            "Helion AI",
            None,
            "string",
            0.98,
            ExtractionOrigin::Landmark1,
            ReviewStatus::AutoApproved,
            None,
        ),
        make_field(
            &doc_helion,
            "annual_value",
            "Annual Value",
            "$215,000",
            "$220,000",
            Some(220_000.0),
            "currency",
            1.0,
            ExtractionOrigin::HumanVerified,
            ReviewStatus::Overridden,
            None,
        ),
        make_field(
            &doc_helion,
            "renewal_date",
            "Renewal Date",
            "2027-01-20",
            "2027-01-20",
            None,
            "date",
            0.94,
            ExtractionOrigin::Landmark1,
            ReviewStatus::AutoApproved,
            None,
        ),
        make_field(
            &doc_helion,
            "auto_renew",
            "Auto-Renew",
            "Automatically renews",
            "Yes",
            None,
            "bool",
            0.95,
            ExtractionOrigin::Landmark1,
            ReviewStatus::AutoApproved,
            None,
        ),
        make_field(
            &doc_helion,
            "liability_cap",
            "Liability Cap",
            "0.5x annual fees",
            "0.5x annual fees",
            None,
            "string",
            0.72,
            ExtractionOrigin::Landmark1,
            ReviewStatus::NeedsReview,
            Some("Below 1x corporate policy"),
        ),
        make_field(
            &doc_helion,
            "payment_terms",
            "Payment Terms",
            "Net 60",
            "Net 60",
            None,
            "string",
            0.93,
            ExtractionOrigin::Landmark1,
            ReviewStatus::AutoApproved,
            None,
        ),
    ];

    LanceLensDatabase {
        sources: vec![doc_acme, doc_helion],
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
        table_version: 10,
    }
}

#[test]
fn content_hash_is_deterministic_sha256_hex() {
    let payload = b"LanceLens contract bytes";
    let h1 = parser::content_hash(payload);
    let h2 = parser::content_hash(payload);
    let h3 = parser::content_hash(b"different bytes");

    assert_eq!(h1, h2);
    assert_ne!(h1, h3);
    assert_eq!(h1.len(), 64);
    assert!(h1.chars().all(|c| c.is_ascii_hexdigit()));
}

#[test]
fn storage_mode_respects_inline_boundary() {
    assert_eq!(parser::storage_mode_for(INLINE_MAX_BYTES - 1), StorageMode::Inline);
    assert_eq!(parser::storage_mode_for(INLINE_MAX_BYTES), StorageMode::UriRef);
}

#[test]
fn chunk_text_is_monotonic_on_unicode_paragraphs() {
    let text = "Section 1 — Café & Résumé Terms\n\n\
                Vendor shall maintain uptime of 99.9% across all regions including Zürich and Montréal.\n\n\
                Section 2 — Pricing Summary — Annual commitment is €120,000 billed annually Net 30.\n\n\
                Section 3 — Renewal & Notice — Written notice 60 days prior prevents automatic renewal.";

    let chunks = parser::chunk_text("doc-uni", "unicode.md", text, 140);
    assert!(chunks.len() >= 2);

    let mut prev_end = 0;
    for chunk in &chunks {
        assert!(!chunk.text.trim().is_empty());
        assert!(chunk.char_start >= prev_end);
        assert!(chunk.char_end > chunk.char_start);
        assert!(chunk.char_end <= text.len());
        assert!(text.is_char_boundary(chunk.char_start));
        assert!(text.is_char_boundary(chunk.char_end));
        prev_end = chunk.char_end;
    }
}

#[test]
fn file_extract_handles_md_html_pdf_and_docx() {
    let md = file_extract::extract_bytes("notes.md", b"# Heading\n\nBody text");
    assert_eq!(md.mime_type, "text/markdown");
    assert!(!md.needs_ocr);
    assert!(md.text.contains("Heading"));

    let html = file_extract::extract_bytes(
        "terms.html",
        b"<html><head><style>body{color:red}</style><script>alert(1)</script></head><body><h1>MSA</h1><p>Annual fee: $50,000 &amp; Net 30.</p></body></html>",
    );
    assert_eq!(html.mime_type, "text/html");
    assert!(!html.text.contains("alert(1)"));
    assert!(!html.text.contains("color:red"));
    assert!(!html.text.contains("<h1>"));
    assert!(html.text.contains("Annual fee: $50,000 & Net 30."));

    let native_pdf = b"%PDF-1.4\n1 0 obj << /Type /Page >> endobj\nBT (Master Services Agreement Annual Subscription Fee 125000 USD Net 30) Tj ET\n%%EOF";
    let parsed_native = file_extract::extract_bytes("native.pdf", native_pdf);
    assert_eq!(parsed_native.mime_type, "application/pdf");
    assert!(!parsed_native.needs_ocr);
    assert!(parsed_native.text.contains("Master Services Agreement"));

    let scanned_pdf = b"%PDF-1.4\n1 0 obj << /Type /Page >> endobj\n2 0 obj << /Type /Page >> endobj\n%%EOF";
    let parsed_scanned = file_extract::extract_bytes("scan.pdf", scanned_pdf);
    assert!(parsed_scanned.needs_ocr);
    assert!(parsed_scanned.ocr_warning.is_some());

    let docx_bytes = b"PK\x03\x04\x14\x00\x00\x00\x00\x00word/document.xml";
    let parsed_docx = file_extract::extract_bytes("contract.docx", docx_bytes);
    assert_eq!(
        parsed_docx.mime_type,
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    );
    assert!(parsed_docx.ocr_warning.is_some());
}

#[test]
fn embeddings_cosine_similarity_and_normalization() {
    let a = embeddings::embed_deterministic("Annual subscription renewal fee Net 30");
    assert_eq!(a.len(), embeddings::EMBEDDING_DIM);

    let norm = a.iter().map(|v| v * v).sum::<f32>().sqrt();
    assert!((norm - 1.0).abs() < 1e-4, "expected unit norm, got {norm}");

    let same_sim = embeddings::cosine_similarity(&a, &a);
    assert!((same_sim - 1.0).abs() < 1e-4, "expected ~1.0, got {same_sim}");

    assert_eq!(embeddings::cosine_similarity(&[1.0, 0.0], &[0.0, 1.0]), 0.0);
    assert_eq!(embeddings::cosine_similarity(&[], &[]), 0.0);
    assert_eq!(embeddings::cosine_similarity(&[1.0, 0.0], &[1.0]), 0.0);
}

#[test]
fn tombstone_document_removes_across_all_tables_idempotently() {
    let mut db = sample_db();
    let initial_version = db.table_version;

    assert!(db.sources.iter().any(|d| d.doc_id == "doc-acme"));
    assert!(db.extractions.iter().any(|f| f.doc_id == "doc-acme"));
    assert!(db.chunks.iter().any(|c| c.doc_id == "doc-acme"));

    let removed_first = gdrive::tombstone_document(&mut db, "doc-acme");
    assert!(removed_first);
    assert_eq!(db.table_version, initial_version + 1);
    assert!(!db.sources.iter().any(|d| d.doc_id == "doc-acme"));
    assert!(!db.extractions.iter().any(|f| f.doc_id == "doc-acme"));
    assert!(!db.chunks.iter().any(|c| c.doc_id == "doc-acme"));

    let removed_second = gdrive::tombstone_document(&mut db, "doc-acme");
    assert!(!removed_second);
    assert_eq!(db.table_version, initial_version + 1);
}

#[test]
fn alerts_evaluate_produces_expected_matches() {
    let db = sample_db();
    let rules = alerts::evaluate(&db);
    assert_eq!(rules.len(), 4);

    let high_value = rules
        .iter()
        .find(|r| r.id == "high-value-auto-renewals")
        .expect("high-value rule");
    assert_eq!(high_value.match_count, 2);

    let low_cap = rules
        .iter()
        .find(|r| r.id == "liability-cap-below-policy")
        .expect("liability cap rule");
    assert_eq!(low_cap.match_count, 1);
    assert_eq!(low_cap.matches[0].doc_id, "doc-helion");

    let conflicts = rules
        .iter()
        .find(|r| r.id == "open-conflicts-low-confidence")
        .expect("conflicts rule");
    assert_eq!(conflicts.match_count, 1);
}

#[tokio::test]
async fn landmark_batch_preserves_approved_and_overridden_fields() {
    let mut db = sample_db();
    let before_version = db.table_version;

    let result = landmark::run_full_collection(&mut db, &landmark::find_template("saas_contract").unwrap()).await;

    assert_eq!(result.docs_processed, 2);
    assert!(result.fields_preserved_human >= 2);
    assert_eq!(db.table_version, before_version + 1);

    let acme_value = db
        .extractions
        .iter()
        .find(|f| f.doc_id == "doc-acme" && f.field_key == "annual_value")
        .expect("acme annual_value");
    assert_eq!(acme_value.review_status, ReviewStatus::Approved);
    assert_eq!(acme_value.origin, ExtractionOrigin::HumanVerified);
    assert_eq!(acme_value.value_normalized, "$148,000");

    let helion_value = db
        .extractions
        .iter()
        .find(|f| f.doc_id == "doc-helion" && f.field_key == "annual_value")
        .expect("helion annual_value");
    assert_eq!(helion_value.review_status, ReviewStatus::Overridden);
    assert_eq!(helion_value.origin, ExtractionOrigin::HumanVerified);
    assert_eq!(helion_value.value_normalized, "$220,000");
}

#[test]
fn ask_routes_quantitative_query_to_deterministic_code() {
    let db = sample_db();
    let response = ask::answer_question(
        &db,
        "What is the total annual contract spend across all vendors?",
        "auto",
    );

    assert_eq!(response.resolved_mode, ask::AskMode::Deterministic);
    assert_eq!(response.engine, "deterministic_code");
    assert_eq!(response.embedding_provider, "none");
    let sql = response.sql_equivalent.expect("sql equivalent");
    assert!(!sql.trim().is_empty());
    assert!(sql.to_uppercase().contains("SELECT"));
    assert_eq!(response.metric_value.as_deref(), Some("$368,000"));
}
