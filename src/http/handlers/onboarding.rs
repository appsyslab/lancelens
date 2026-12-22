use laravel::inertia::{self, Page, props};

use crate::services::{landmark, store};

pub async fn index() -> laravel::Result<Page> {
    let mut db = store::load()?;
    db.settings.landbase_configured = landmark::is_configured();

    let total_chars: usize = db.sources.iter().map(|s| s.full_text.chars().count()).sum();
    let estimated_cost = landmark::estimate_cost_usd(total_chars);

    Ok(inertia::render(
        "Onboarding/Index",
        props! {
            templates => landmark::load_all_templates()?,
            settings => db.settings,
            docCount => db.sources.len(),
            totalChars => total_chars,
            estimatedCost => estimated_cost,
        },
    ))
}
