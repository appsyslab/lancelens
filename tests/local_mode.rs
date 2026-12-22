use std::fs;
use std::path::Path;

use app::services::{ask, embeddings, gdrive, landmark, store};
use app::support::lancelens::{DEFAULT_CONFIDENCE_THRESHOLD, LanceLensDatabase, WorkspaceSettings};
use laravel::http::client;
use laravel::testing::prelude::*;

const CONTRACT: &str = "Vendor: Acme Test. Annual fee: $10,000 billed annually Net 30. Renewal Date: 2027-01-01.";

fn app_with_keys() -> Application {
    app::testing::configure()
        .with_envs([
            ("LANDBASE_API_KEY", "test-landbase-key"),
            ("LANDBASE_API_URL", "https://landbase.test/extract"),
            ("OPENAI_API_KEY", "test-openai-key"),
            ("VOYAGE_API_KEY", "test-voyage-key"),
        ])
        .create()
}

fn workspace(extraction_mode: &str, embedding_provider: &str) -> LanceLensDatabase {
    let mut db = LanceLensDatabase {
        sources: Vec::new(),
        extractions: Vec::new(),
        chunks: Vec::new(),
        settings: WorkspaceSettings {
            landbase_configured: true,
            extraction_mode: extraction_mode.into(),
            embedding_provider: embedding_provider.into(),
            synthesis_provider: "local_ollama".into(),
            confidence_threshold: DEFAULT_CONFIDENCE_THRESHOLD,
            inline_max_mb: 5,
            privacy_mode: "local_only".into(),
            gdrive_connected: false,
            gdrive_folder: String::new(),
        },
        table_version: 1,
    };
    store::ingest_document(
        &mut db,
        "acme.txt".into(),
        "upload".into(),
        CONTRACT.into(),
        "2026-12-21".into(),
    );
    db
}

#[laravel::test(app = app_with_keys)]
async fn local_mode_sends_nothing_even_with_keys_saved(_app: Application) {
    assert!(landmark::is_configured());

    for mode in ["level1_deterministic", "level2_landmark_ready"] {
        let http = client::fake();
        let mut db = workspace(mode, "local_hash");
        assert!(db.settings.is_local_only());

        let (preview, error) = landmark::preview_extraction_live(&db, "saas_contract", 3).await;
        assert_eq!(preview.origin, "simulated_preview");
        assert_eq!(error, None);

        let run = landmark::run_full_collection(&mut db, "saas_contract").await;
        assert_eq!(run.origin, "deterministic");
        assert_eq!(run.docs_processed, 1);

        let template = landmark::find_template("saas_contract");
        let blocked = landmark::extract_live(&db.settings, CONTRACT, &template).await;
        assert!(blocked.unwrap_err().contains("nothing was sent"));

        embeddings::embed_text(CONTRACT, &db.settings).await;
        ask::answer_question(&db, "payment schedule", "hybrid");
        assert!(gdrive::list_changes_live(&db.settings, "token", "1").await.is_err());

        http.assert_nothing_sent();
    }
}

#[laravel::test(app = app_with_keys)]
async fn local_embeddings_only_contact_this_machine(_app: Application) {
    let http = client::fake();
    let db = workspace("level1_deterministic", "local_ollama");

    embeddings::embed_text(CONTRACT, &db.settings).await;

    http.assert_sent_count(1);
    http.assert_not_sent(|request| !request.url().starts_with("http://127.0.0.1:11434/"));
}

#[laravel::test(app = app_with_keys)]
async fn landmark_mode_sends_documents_to_landbase(_app: Application) {
    let http = client::fake().with(
        "landbase.test/*",
        json!({ "fields": { "vendor": { "value": "Acme Test", "confidence": 0.97 } } }),
    );
    let mut db = workspace("level2_landmark", "local_ollama");
    assert!(!db.settings.is_local_only());

    let run = landmark::run_full_collection(&mut db, "saas_contract").await;

    assert_eq!(run.origin, "landmark1");
    http.assert_sent_count(1);
    http.assert_sent(|request| {
        request.url() == "https://landbase.test/extract"
            && request.has_header("authorization", "Bearer test-landbase-key")
            && request.data()["text"] == CONTRACT
    });
}

#[laravel::test(app = app_with_keys)]
async fn choosing_one_service_does_not_allow_another(_app: Application) {
    let http = client::fake();
    let mut db = workspace("level1_deterministic", "openai");

    landmark::run_full_collection(&mut db, "saas_contract").await;
    embeddings::embed_text(CONTRACT, &db.settings).await;

    http.assert_sent_count(1);
    http.assert_sent(|request| request.url().starts_with("https://api.openai.com/"));
}

#[test]
fn outside_requests_all_go_through_the_outbound_service() {
    fn visit(dir: &Path, offenders: &mut Vec<String>) {
        for entry in fs::read_dir(dir).unwrap() {
            let path = entry.unwrap().path();
            if path.is_dir() {
                visit(&path, offenders);
            } else if !path.ends_with("services/outbound.rs")
                && fs::read_to_string(&path).unwrap().contains("http::client")
            {
                offenders.push(path.display().to_string());
            }
        }
    }

    let mut offenders = Vec::new();
    visit(&Path::new(env!("CARGO_MANIFEST_DIR")).join("src"), &mut offenders);

    assert!(offenders.is_empty(), "use services::outbound instead: {offenders:?}");
}
