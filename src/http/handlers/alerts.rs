use laravel::inertia::{self, Page, props};

use crate::services::{alerts, store};

pub async fn index() -> laravel::Result<Page> {
    let db = store::load()?;
    let rules = alerts::evaluate(&db);
    let total_matches: usize = rules.iter().map(|r| r.match_count).sum();

    Ok(inertia::render(
        "Alerts/Index",
        props! {
            rules,
            totalMatches => total_matches,
        },
    ))
}
