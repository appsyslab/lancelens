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

pub async fn show() -> laravel::Result<Page> {
    let mut db = store::load()?;
    db.settings.landbase_configured = landmark::is_configured();

    Ok(inertia::render(
        "Settings/Show",
        props! {
            settings => db.settings,
        },
    ))
}

pub async fn update(Valid(input): Valid<UpdateSettingsInput>) -> laravel::Result<Redirect> {
    if let Some(key) = input.landbase_api_key
        && !key.trim().is_empty()
    {
        landmark::save_api_key(&key)?;
    }

    store::update(|db| {
        db.settings.extraction_mode = input.extraction_mode;
        db.settings.embedding_provider = input.embedding_provider;
        db.settings.synthesis_provider = input.synthesis_provider;
        db.settings.confidence_threshold = input.confidence_threshold.clamp(0.5, 0.99);
        db.settings.landbase_configured = landmark::is_configured();

        db.settings.privacy_mode = if db.settings.is_local_only() {
            "local_only".into()
        } else {
            "external_byok".into()
        };
    })?;
    Ok(Redirect::to("/settings"))
}
