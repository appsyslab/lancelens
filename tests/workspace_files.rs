use std::fs;
use std::path::PathBuf;

use app::services::{landmark, store};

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
