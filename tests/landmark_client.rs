use app::services::landmark::{self, PreviewFieldResult, SchemaFieldSpec, SchemaTemplate};
use app::services::{gdrive, landmark_client, store};
use app::support::lancelens::{
    DEFAULT_CONFIDENCE_THRESHOLD, ExtractionOrigin, LanceLensDatabase, ReviewStatus, WorkspaceSettings,
};
use laravel::http::client;
use laravel::testing::prelude::*;
use serde_json::Value;

const ENDPOINT: &str = "https://api.landbase.com/inference/extractions";

fn app_with_key() -> Application {
    app::testing::configure()
        .with_envs([
            ("LANDBASE_API_KEY", "test-landbase-key"),
            ("LANDBASE_API_URL", "https://api.landbase.com/v1/landmark/extract"),
        ])
        .create()
}

fn settings() -> WorkspaceSettings {
    WorkspaceSettings {
        landbase_configured: true,
        extraction_mode: "level2_landmark".into(),
        embedding_provider: "local_hash".into(),
        synthesis_provider: "local_ollama".into(),
        confidence_threshold: DEFAULT_CONFIDENCE_THRESHOLD,
        inline_max_mb: 5,
        privacy_mode: "local_only".into(),
        gdrive_connected: false,
        gdrive_folder: String::new(),
    }
}

fn template(fields: &[(&str, &str)]) -> SchemaTemplate {
    SchemaTemplate {
        id: "test".into(),
        name: "Test".into(),
        description: String::new(),
        category: String::new(),
        is_custom: true,
        fields: fields
            .iter()
            .map(|(key, data_type)| SchemaFieldSpec {
                key: (*key).into(),
                label: (*key).into(),
                data_type: (*data_type).into(),
                prompt: format!("The {key}."),
                required: true,
            })
            .collect(),
    }
}

/// A live Landmark-1 response to one of the made-up documents.
fn recorded(file: &str) -> (String, Value) {
    let all: Vec<Value> = serde_json::from_str(include_str!("fixtures/landmark/recorded.json")).unwrap();
    let found = all.into_iter().find(|entry| entry["file"] == file).unwrap();
    (found["text"].as_str().unwrap().into(), found["response"].clone())
}

fn bound(value: Value, start: usize, end: usize) -> Value {
    json!({ "status": "bound", "value": value, "confidence": 0.99, "span": [start, end], "binding": {} })
}

async fn extract_one(text: &str, data_type: &str, answer: Value) -> Result<PreviewFieldResult, String> {
    let _http = client::fake().with("api.landbase.com/*", json!({ "answers": { "field": answer } }));
    landmark_client::extract(&settings(), text, &template(&[("field", data_type)]))
        .await
        .map(|mut fields| fields.remove(0))
}

#[laravel::test(app = app_with_key)]
async fn sends_the_documented_request(_app: Application) {
    let http = client::fake().with("api.landbase.com/*", 503);

    let template = template(&[
        ("total", "currency"),
        ("due", "date"),
        ("renews", "bool"),
        ("PO number", "string"),
    ]);
    landmark_client::extract(&settings(), "Some text", &template)
        .await
        .unwrap_err();

    http.assert_sent(|request| {
        let body = request.data();
        request.url() == ENDPOINT
            && request.has_header("authorization", "Bearer test-landbase-key")
            && body["model"] == "landmark-1"
            && body["state"] == "Some text"
            && body["fields"]["total"] == json!({ "type": "number", "instructions": "The total." })
            && body["fields"]["due"]["type"] == "date"
            && body["fields"]["renews"]["type"] == "text"
            && body["fields"]["field_3"]["type"] == "text"
    });
}

#[laravel::test(app = app_with_key)]
async fn reads_a_recorded_certificate(_app: Application) {
    let (text, response) = recorded("certificates/certificate_03.pdf");
    let _http = client::fake().with("api.landbase.com/*", response);

    let template = template(&[
        ("policy_number", "string"),
        ("expiry_date", "date"),
        ("each_occurrence", "currency"),
    ]);
    let fields = landmark_client::extract(&settings(), &text, &template).await.unwrap();

    let values: Vec<_> = fields
        .iter()
        .map(|field| (field.value_raw.as_str(), field.value_normalized.as_str()))
        .collect();
    assert_eq!(
        values,
        [
            ("GL-27077", "GL-27077"),
            ("10/05/2027", "2027-10-05"),
            ("$500,000", "$500,000")
        ]
    );
    assert!(
        fields
            .iter()
            .all(|field| field.confidence > 0.9 && field.note.is_none())
    );
}

#[laravel::test(app = app_with_key)]
async fn a_date_that_can_be_read_two_ways_goes_to_review(_app: Application) {
    let (text, response) = recorded("invoices/invoice_05.pdf");
    let _http = client::fake().with("api.landbase.com/*", response);
    let mut db = LanceLensDatabase {
        sources: Vec::new(),
        extractions: Vec::new(),
        chunks: Vec::new(),
        settings: settings(),
        table_version: 1,
        positions_in_characters: true,
    };
    store::ingest_document(
        &mut db,
        "invoice.txt".into(),
        "upload".into(),
        text,
        "2026-12-21".into(),
    );

    db.extractions.clear();
    let template = template(&[("due_date", "date"), ("total", "currency")]);
    let run = landmark::run_full_collection(&mut db, &template).await;

    assert_eq!((run.origin.as_str(), run.error), ("landmark1", None));
    let due = db
        .extractions
        .iter()
        .find(|field| field.field_key == "due_date")
        .unwrap();
    assert_eq!(due.value_normalized, "07/11/2026");
    assert_eq!(due.review_status, ReviewStatus::NeedsReview);
    assert!(due.review_note.is_some());
    assert!(due.conflict_note.is_none());
}

#[laravel::test(app = app_with_key)]
async fn positions_count_characters_not_bytes(_app: Application) {
    let field = extract_one("😀 é — Ada paid", "string", bound(json!("Ada"), 6, 9))
        .await
        .unwrap();
    assert_eq!((field.value_raw.as_str(), field.char_start), ("Ada", 6));
}

#[laravel::test(app = app_with_key)]
async fn yes_or_no_comes_from_the_sentence_and_needs_review(_app: Application) {
    for (text, expected) in [
        ("It does not renew automatically.", "No"),
        ("It will renew automatically.", "Yes"),
    ] {
        let end = text.chars().count();
        let field = extract_one(text, "bool", bound(json!(text), 0, end)).await.unwrap();
        assert_eq!(field.value_normalized, expected);
        assert!(field.note.is_some());
    }
}

#[laravel::test(app = app_with_key)]
async fn a_number_written_in_words_keeps_its_real_value(_app: Application) {
    let field = extract_one("$1.2 million", "currency", bound(json!(1_200_000.0), 0, 12))
        .await
        .unwrap();
    assert_eq!(field.value_normalized.parse::<f64>(), Ok(1_200_000.0));
}

#[laravel::test(app = app_with_key)]
async fn unexpected_answers_are_errors(_app: Application) {
    let no_position = json!({ "status": "bound", "value": "Ada", "confidence": 0.9, "binding": {} });
    for answer in [json!({}), json!("Ada"), no_position, bound(json!("Ada"), 0, 99)] {
        assert!(extract_one("Ada", "string", answer).await.is_err());
    }
}

#[laravel::test(app = app_with_key)]
async fn the_key_test_needs_correct_values(_app: Application) {
    let missing = json!({ "status": "missing", "value": null, "confidence": 0.9, "binding": {} });
    let mut answers = json!({
        "vendor": bound(json!("Acme Test"), 8, 17),
        "annual_value": bound(json!(10_000), 31, 38),
        "renewal_date": bound(json!("2027-01-01"), 54, 64),
        "auto_renew": missing, "liability_cap": missing, "payment_terms": missing,
    });
    let template = landmark::find_template("saas_contract").unwrap();

    let http = client::fake().with("api.landbase.com/*", json!({ "answers": answers }));
    assert_eq!(landmark_client::test_key(&settings(), &template).await, Ok(3));
    drop(http);

    answers["vendor"] = missing;
    let _http = client::fake().with("api.landbase.com/*", json!({ "answers": answers }));
    assert!(landmark_client::test_key(&settings(), &template).await.is_err());
}

/// Sends only made-up text. Run with `cargo test --test landmark_client -- --ignored`.
#[laravel::test]
#[ignore = "calls Landbase and needs LANDBASE_API_KEY"]
async fn live_landmark_reads_the_made_up_documents(_app: Application) {
    let contract = landmark::find_template("saas_contract").unwrap();
    assert_eq!(landmark_client::test_key(&settings(), &contract).await, Ok(3));

    let (text, _) = recorded("certificates/certificate_03.pdf");
    let template = template(&[
        ("policy_number", "string"),
        ("expiry_date", "date"),
        ("each_occurrence", "currency"),
    ]);
    let fields = landmark_client::extract(&settings(), &text, &template).await.unwrap();
    for field in &fields {
        println!(
            "{}: {:?} -> {} ({})",
            field.field_key, field.value_raw, field.value_normalized, field.confidence
        );
    }
    assert!(fields.iter().all(|field| field.found));
}

fn contract_workspace() -> LanceLensDatabase {
    let mut db = LanceLensDatabase {
        sources: Vec::new(),
        extractions: Vec::new(),
        chunks: Vec::new(),
        settings: settings(),
        table_version: 1,
        positions_in_characters: true,
    };
    let text = "Vendor: Acme Test. Annual fee: $10,000 billed annually Net 30. Renewal Date: 2027-01-01.";
    store::ingest_document(
        &mut db,
        "acme.txt".into(),
        "upload".into(),
        text.into(),
        "2026-12-21".into(),
    );
    db
}

#[laravel::test(app = app_with_key)]
async fn local_guesses_are_never_approved_automatically(_app: Application) {
    let mut db = contract_workspace();
    db.settings.extraction_mode = "level1_deterministic".into();
    db.settings.confidence_threshold = 0.5;

    let template = landmark::find_template("saas_contract").unwrap();
    let run = landmark::run_full_collection(&mut db, &template).await;

    assert!(run.fields_written > 0);
    assert!(
        db.extractions
            .iter()
            .all(|field| field.review_status == ReviewStatus::NeedsReview)
    );
}

#[laravel::test(app = app_with_key)]
async fn a_failed_run_keeps_earlier_landmark_values(_app: Application) {
    let mut db = contract_workspace();
    let template = template(&[("annual_value", "currency")]);
    let answer = json!({ "answers": { "annual_value": bound(json!(10_000), 31, 38) } });

    let http = client::fake().with("api.landbase.com/*", answer);
    landmark::run_full_collection(&mut db, &template).await;
    drop(http);

    let _http = client::fake().with("api.landbase.com/*", 402);
    let run = landmark::run_full_collection(&mut db, &template).await;

    assert_eq!(run.docs_failed, 1);
    assert!(run.error.unwrap().contains("Add funds"));
    let value = db
        .extractions
        .iter()
        .find(|field| field.field_key == "annual_value")
        .unwrap();
    assert_eq!(value.origin, ExtractionOrigin::Landmark1);
    assert_eq!(value.review_status, ReviewStatus::AutoApproved);
}

#[laravel::test(app = app_with_key)]
async fn a_long_run_keeps_changes_made_while_it_was_running(_app: Application) {
    let mut db = contract_workspace();
    let doomed = store::ingest_document(
        &mut db,
        "old.txt".into(),
        "upload".into(),
        "Old".into(),
        "2026-12-21".into(),
    );
    let template = template(&[("annual_value", "currency")]);
    let answer = json!({ "answers": { "annual_value": bound(json!(10_000), 0, 3) } });
    let _http = client::fake().with("api.landbase.com/*", answer);

    let run = landmark::extract_collection(&db, &template).await;

    let reviewed = db
        .extractions
        .iter_mut()
        .find(|field| field.field_key == "annual_value")
        .unwrap();
    reviewed.value_normalized = "$12,000".into();
    reviewed.review_status = ReviewStatus::Overridden;
    gdrive::tombstone_document(&mut db, &doomed.doc_id);
    store::ingest_document(
        &mut db,
        "new.txt".into(),
        "upload".into(),
        "New".into(),
        "2026-12-21".into(),
    );

    let result = landmark::apply_run(&mut db, run);

    assert_eq!(result.fields_preserved_human, 1);
    assert_eq!(db.sources.len(), 2);
    assert!(db.sources.iter().any(|doc| doc.filename == "new.txt"));
    assert!(db.extractions.iter().all(|field| field.doc_id != doomed.doc_id));
    let value = db
        .extractions
        .iter()
        .find(|field| field.field_key == "annual_value")
        .unwrap();
    assert_eq!(value.value_normalized, "$12,000");
}
