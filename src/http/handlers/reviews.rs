use laravel::inertia::{self, Page, props};
use laravel::prelude::*;

use crate::services::store;
use crate::support::lancelens::{ExtractionOrigin, ReviewStatus, SourceStatus};

#[laravel::input]
#[validate(anyone)]
pub struct ReviewDecisionInput {
    #[validate(required)]
    pub extraction_id: String,
    #[validate(required)]
    pub action: String,
    pub value_normalized: Option<String>,
}

fn reviewer_name() -> String {
    std::env::var("LANCELENS_ANALYST_NAME")
        .ok()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "Analyst".to_string())
}

pub async fn index() -> laravel::Result<Page> {
    let db = store::load()?;
    let items: Vec<_> = db
        .extractions
        .iter()
        .filter(|e| e.review_status == ReviewStatus::NeedsReview || e.conflict_note.is_some())
        .cloned()
        .collect();

    let resolved: Vec<_> = db
        .extractions
        .iter()
        .filter(|e| matches!(e.review_status, ReviewStatus::Approved | ReviewStatus::Overridden))
        .cloned()
        .collect();

    Ok(inertia::render(
        "Review/Index",
        props! {
            items,
            resolved,
            sources => db.sources,
        },
    ))
}

pub async fn store(Valid(input): Valid<ReviewDecisionInput>) -> laravel::Result<Redirect> {
    let now = laravel::now().to_string();
    let (db, ()) = store::update(|db| {
        let mut target_doc_id = None;

        if let Some(field) = db
            .extractions
            .iter_mut()
            .find(|f| f.extraction_id == input.extraction_id)
        {
            target_doc_id = Some(field.doc_id.clone());
            match input.action.as_str() {
                "approve" => {
                    field.review_status = ReviewStatus::Approved;
                    field.origin = ExtractionOrigin::HumanVerified;
                    field.confidence = 1.0;
                    field.reviewed_by = Some(reviewer_name());
                    field.reviewed_at = Some(now);
                }
                "override" => {
                    if let Some(val) = input.value_normalized
                        && !val.trim().is_empty()
                    {
                        let cleaned = val.trim().to_string();
                        if field.data_type == "currency"
                            && let Ok(n) = cleaned.trim_start_matches('$').replace(',', "").parse::<f64>()
                        {
                            field.numeric_value = Some(n);
                        }
                        field.value_normalized = cleaned;
                    }
                    field.review_status = ReviewStatus::Overridden;
                    field.origin = ExtractionOrigin::HumanVerified;
                    field.confidence = 1.0;
                    field.conflict_note = None;
                    field.reviewed_by = Some(reviewer_name());
                    field.reviewed_at = Some(now);
                }
                _ => {}
            }
        }

        if let Some(doc_id) = target_doc_id {
            let still_needs_review = db
                .extractions
                .iter()
                .any(|f| f.doc_id == doc_id && f.review_status == ReviewStatus::NeedsReview);
            if let Some(doc) = db.sources.iter_mut().find(|d| d.doc_id == doc_id) {
                doc.status = if still_needs_review {
                    SourceStatus::ReviewNeeded
                } else {
                    SourceStatus::Indexed
                };
            }
            db.table_version += 1;
        }
    })?;
    store::sync_to_lance(&db).await;
    Ok(Redirect::to("/review"))
}
