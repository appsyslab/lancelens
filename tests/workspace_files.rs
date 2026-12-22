use std::fs;
use std::path::PathBuf;

use app::services::{landmark, store};
use app::support::lancelens::LanceLensDatabase;

/// A folder that is removed when the test ends.
struct Folder(PathBuf);

impl Folder {
    fn new(name: &str) -> Self {
        let path = std::env::temp_dir().join(format!("lancelens-{name}-{}", std::process::id()));
        fs::create_dir_all(&path).unwrap();
        Self(path)
    }

    fn file(&self) -> PathBuf {
        self.0.join("data.json")
    }
}

impl Drop for Folder {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

#[test]
fn an_unreadable_workspace_is_never_replaced() {
    let folder = Folder::new("unreadable");

    for damaged in [r#"{ "sources": [ { "doc_id": "mine""#, "", r#"{ "sources": [] }"#] {
        fs::write(folder.file(), damaged).unwrap();

        let message = store::load_from(&folder.file()).unwrap_err().to_string();

        assert!(message.contains("has not been changed"));
        assert_eq!(fs::read_to_string(folder.file()).unwrap(), damaged);
    }
}

#[test]
fn a_new_workspace_starts_with_samples_and_reloads() {
    let folder = Folder::new("new");

    let created = store::load_from(&folder.file()).unwrap();
    let reloaded = store::load_from(&folder.file()).unwrap();

    assert!(!created.sources.is_empty());
    assert_eq!(created.sources.len(), reloaded.sources.len());
    assert_eq!(
        fs::read_dir(&folder.0).unwrap().count(),
        1,
        "no temporary files are left behind"
    );
}

#[test]
fn saving_a_template_never_replaces_unreadable_templates() {
    let folder = Folder::new("templates");
    fs::write(folder.file(), "[ damaged").unwrap();

    let template = landmark::starter_templates().remove(0);

    assert!(landmark::save_custom_template_to(&folder.file(), template.clone()).is_err());
    assert_eq!(fs::read_to_string(folder.file()).unwrap(), "[ damaged");

    fs::remove_file(folder.file()).unwrap();
    landmark::save_custom_template_to(&folder.file(), template).unwrap();
    assert!(fs::read_to_string(folder.file()).unwrap().contains("saas_contract"));
}

#[test]
fn changes_made_at_the_same_time_are_all_kept() {
    let folder = Folder::new("overlap");
    let before = store::load_from(&folder.file()).unwrap().table_version;

    std::thread::scope(|scope| {
        for _ in 0..8 {
            scope.spawn(|| store::update_at(&folder.file(), |db| db.table_version += 1).unwrap());
        }
    });

    assert_eq!(store::load_from(&folder.file()).unwrap().table_version, before + 8);
}

#[test]
fn sample_positions_match_their_text() {
    let folder = Folder::new("samples");
    assert_positions_match(&store::load_from(&folder.file()).unwrap());
}

#[test]
fn positions_saved_as_bytes_are_corrected_on_load() {
    let folder = Folder::new("bytes");
    let mut old = store::load_from(&folder.file()).unwrap();
    old.positions_in_characters = false;
    for doc in &old.sources {
        let to_bytes = |position: usize| {
            doc.full_text
                .char_indices()
                .nth(position)
                .map_or(doc.full_text.len(), |(byte, _)| byte)
        };
        for field in old.extractions.iter_mut().filter(|field| field.doc_id == doc.doc_id) {
            (field.char_start, field.char_end) = (to_bytes(field.char_start), to_bytes(field.char_end));
        }
        for chunk in old.chunks.iter_mut().filter(|chunk| chunk.doc_id == doc.doc_id) {
            (chunk.char_start, chunk.char_end) = (to_bytes(chunk.char_start), to_bytes(chunk.char_end));
        }
    }
    let mut json = serde_json::to_value(&old).unwrap();
    json.as_object_mut().unwrap().remove("positions_in_characters");
    fs::write(folder.file(), json.to_string()).unwrap();

    let loaded = store::load_from(&folder.file()).unwrap();

    assert!(loaded.positions_in_characters);
    assert_positions_match(&loaded);
    let meridian = loaded
        .extractions
        .iter()
        .find(|field| field.value_raw == "$84,500")
        .unwrap();
    assert!(meridian.char_end > 0);
}

fn assert_positions_match(db: &LanceLensDatabase) {
    let read = |doc_id: &str, start: usize, end: usize| -> String {
        let doc = db.sources.iter().find(|doc| doc.doc_id == doc_id).unwrap();
        doc.full_text.chars().skip(start).take(end - start).collect()
    };
    for field in db.extractions.iter().filter(|field| field.char_end > 0) {
        assert_eq!(read(&field.doc_id, field.char_start, field.char_end), field.value_raw);
    }
    for chunk in &db.chunks {
        assert_eq!(read(&chunk.doc_id, chunk.char_start, chunk.char_end), chunk.text);
    }
}
