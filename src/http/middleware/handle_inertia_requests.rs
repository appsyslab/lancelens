use laravel::inertia::{self, Props, props};
use laravel::prelude::*;

use crate::services::store;
use crate::support::lancelens::ReviewStatus;

pub struct HandleInertiaRequests;

impl inertia::Middleware for HandleInertiaRequests {
    async fn share(&self, request: &Request) -> laravel::Result<Props> {
        // The page itself reports an unreadable workspace, and that error page also needs these props.
        let Ok(db) = store::load() else {
            return Ok(props! { name => "LanceLens" });
        };
        let review_count = db
            .extractions
            .iter()
            .filter(|e| e.review_status == ReviewStatus::NeedsReview || e.conflict_note.is_some())
            .count();

        Ok(props! {
            name => "LanceLens",
            status => request.session().ok().and_then(|session| session.get::<String>("status")),
            reviewCount => review_count,
            privacyMode => db.settings.privacy_mode,
            landbaseConfigured => db.settings.landbase_configured,
            tableVersion => db.table_version,
        })
    }

    fn error_page(&self) -> Option<&str> {
        Some("Error")
    }
}
