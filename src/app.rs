use laravel::foundation::ApplicationBuilder;
use laravel::inertia::props;
use laravel::prelude::*;
use laravel::{inertia, model};
use serde_json::json;

use crate::http::middleware::{HandleInertiaRequests, example_middleware};
use crate::models::User;
use crate::routes;
use crate::services::json_file::JsonFileError;

laravel::db::migrations!(fn migrations = "database/migrations");

pub fn configure() -> ApplicationBuilder {
    Application::configure()
        .with_migrations(migrations())
        .with_schema(laravel::db::schema!("database/schema"))
        .with_auth(|auth, _| {
            auth.session::<model::Users<User>>();
        })
        .with_routing(|routing, _| {
            routing
                .web(routes::web::routes)
                .api(routes::api::routes)
                .channels(routes::channels::routes)
                .health("/up");
        })
        .with_errors(|errors, _| {
            errors.render(|error: &JsonFileError, request, status| {
                let message = error.to_string();
                if request.wants_json() {
                    return Some((status, Json(json!({ "message": message }))).into_response());
                }
                let error = json!({ "status": status.as_u16(), "message": message });
                let page = request.inertia()?.render("Error", props! { error => error });
                Some((status, page).into_response())
            });
        })
        .with_middleware(|middleware, _| {
            middleware.web(|web| {
                web.append(inertia::middleware(HandleInertiaRequests))
                    .append(example_middleware);
            });
        })
}

pub fn create() -> Application {
    configure().create()
}
