use laravel::inertia::{self, Page, props};
use laravel::prelude::*;

use crate::services::{ask, store};

#[laravel::query]
pub struct AskQuery {
    pub q: Option<String>,
    pub mode: Option<String>,
}

pub async fn index(Query(params): Query<AskQuery>) -> laravel::Result<Page> {
    let db = store::load()?;
    let query = params.q.unwrap_or_default().trim().to_string();
    let mode = params
        .mode
        .as_deref()
        .map(ask::AskMode::parse)
        .unwrap_or(ask::AskMode::Auto)
        .as_str()
        .to_string();

    let response = if query.is_empty() {
        None
    } else {
        Some(ask::answer_question(&db, &query, &mode))
    };

    let starter_prompts = ask::starter_prompts();

    Ok(inertia::render(
        "Ask/Index",
        props! {
            query,
            mode,
            response,
            starterPrompts => starter_prompts,
            sources => db.sources,
        },
    ))
}
