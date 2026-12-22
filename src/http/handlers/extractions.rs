use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use uuid::Uuid;

use crate::services::landmark::{SchemaFieldSpec, SchemaTemplate};
use crate::services::{landmark, store};

#[laravel::input]
#[validate(anyone)]
pub struct PreviewInput {
    #[validate(required)]
    pub template_id: String,
}

#[laravel::input]
#[validate(anyone)]
pub struct CreateTemplateInput {
    #[validate(required)]
    pub name: String,
    pub category: Option<String>,
    pub description: Option<String>,
    pub fields_json: String,
}

#[laravel::input]
#[validate(anyone)]
pub struct DeleteTemplateInput {
    #[validate(required)]
    pub template_id: String,
}

pub async fn index() -> laravel::Result<Page> {
    let mut db = store::load()?;
    db.settings.landbase_configured = landmark::is_configured();
    let templates = landmark::load_all_templates()?;
    let preview = landmark::preview_extraction(&db, &templates[0], landmark::DEFAULT_PREVIEW_DOCS);

    Ok(inertia::render(
        "Schema/Index",
        props! {
            templates => templates,
            preview => preview,
            settings => db.settings,
            liveError => Option::<String>::None,
        },
    ))
}

pub async fn preview(Valid(input): Valid<PreviewInput>) -> laravel::Result<Page> {
    let mut db = store::load()?;
    db.settings.landbase_configured = landmark::is_configured();
    let templates = landmark::load_all_templates()?;
    let template = landmark::find_template(input.template_id.trim())?;
    let (preview, live_error) = landmark::preview_extraction_live(&db, &template, landmark::DEFAULT_PREVIEW_DOCS).await;

    Ok(inertia::render(
        "Schema/Index",
        props! {
            templates => templates,
            preview => preview,
            settings => db.settings,
            liveError => live_error,
        },
    ))
}

pub async fn store_template(Valid(input): Valid<CreateTemplateInput>) -> laravel::Result<Page> {
    let db = store::load()?;
    let parsed_fields: Vec<SchemaFieldSpec> = serde_json::from_str(&input.fields_json).unwrap_or_default();

    let slug = input
        .name
        .to_lowercase()
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '_' })
        .collect::<String>()
        .trim_matches('_')
        .to_string();
    let template_id = if slug.is_empty() {
        format!("custom_{}", &Uuid::new_v4().to_string()[..6])
    } else {
        format!("custom_{slug}_{}", &Uuid::new_v4().to_string()[..4])
    };

    let template = SchemaTemplate {
        id: template_id,
        name: input.name.trim().to_string(),
        category: input
            .category
            .map(|c| c.trim().to_string())
            .filter(|c| !c.is_empty())
            .unwrap_or_else(|| "Custom".into()),
        description: input
            .description
            .map(|d| d.trim().to_string())
            .filter(|d| !d.is_empty())
            .unwrap_or_else(|| "Custom Landmark-1 structured extraction schema.".into()),
        is_custom: true,
        fields: parsed_fields
            .into_iter()
            .filter(|f| !f.label.trim().is_empty())
            .collect(),
    };

    let preview = landmark::preview_extraction(&db, &template, landmark::DEFAULT_PREVIEW_DOCS);
    landmark::save_custom_template(template)?;
    let templates = landmark::load_all_templates()?;

    Ok(inertia::render(
        "Schema/Index",
        props! {
            templates => templates,
            preview => preview,
            settings => db.settings,
        },
    ))
}

pub async fn run_batch(Valid(input): Valid<PreviewInput>) -> laravel::Result<Redirect> {
    let template = landmark::find_template(input.template_id.trim())?;
    let extracted = landmark::extract_collection(&store::load()?, &template).await;
    let (_, run) = store::update(|db| landmark::apply_run(db, extracted))?;

    if let Some(error) = run.error {
        inertia::flash(
            "warning",
            format!(
                "Landmark-1 failed on {} of {} documents. Their earlier Landmark-1 values were kept, and any local guesses are in Review. First error: {error}",
                run.docs_failed, run.docs_processed
            ),
        )?;
    }
    Ok(Redirect::to("/"))
}

pub async fn destroy_template(Valid(input): Valid<DeleteTemplateInput>) -> laravel::Result<Redirect> {
    landmark::delete_custom_template(input.template_id.trim())?;
    Ok(Redirect::to("/schema"))
}
