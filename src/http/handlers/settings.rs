use laravel::inertia::{self, Page, props};
use laravel::prelude::*;

use crate::services::{landmark, store};

#[laravel::input]
#[validate(anyone)]
pub struct UpdateSettingsInput {
    #[validate(required)]
    pub extraction_mode: String,
    #[validate(required)]
    pub embedding_provider: String,
    #[validate(required)]
    pub synthesis_provider: String,
    pub confidence_threshold: f32,
    pub landbase_api_key: Option<String>,
}

pub async fn show() -> Page {
    let mut db = store::load();
    db.settings.landbase_configured = landmark::is_configured();

    inertia::render(
        "Settings/Show",
        props! {
            settings => db.settings,
        },
    )
}

pub async fn update(Valid(input): Valid<UpdateSettingsInput>) -> laravel::Result<Redirect> {
    let mut db = store::load();
    db.settings.extraction_mode = input.extraction_mode;
    db.settings.embedding_provider = input.embedding_provider;
    db.settings.synthesis_provider = input.synthesis_provider;
    db.settings.confidence_threshold = input.confidence_threshold.clamp(0.5, 0.99);

    if let Some(key) = input.landbase_api_key
        && !key.trim().is_empty()
    {
        let _ = landmark::save_api_key(&key);
    }
    db.settings.landbase_configured = landmark::is_configured();

    let uses_external = db.settings.extraction_mode == "level2_landmark"
        || !db.settings.embedding_provider.starts_with("local")
        || !db.settings.synthesis_provider.starts_with("local");
    db.settings.privacy_mode = if uses_external {
        "external_byok".into()
    } else {
        "local_only".into()
    };

    let _ = store::save(&db);
    Ok(Redirect::to("/settings"))
}
