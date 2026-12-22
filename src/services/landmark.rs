use std::fs;
use std::path::PathBuf;

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value, json};

use crate::config::services::Landbase;
use crate::services::outbound::{self, Service};
use crate::support::lancelens::{
    ExtractedField, ExtractionOrigin, LanceLensDatabase, ParseLevel, ReviewStatus, SourceDocument, SourceStatus,
    WorkspaceSettings,
};

const CUSTOM_TEMPLATES_PATH: &str = "storage/lancelens/custom_templates.json";
const KEY_FILE_PATH: &str = "storage/lancelens/.landbase_key";
pub const DEFAULT_API_URL: &str = "https://api.landbase.com/v1/landmark/extract";

pub fn resolve_api_key() -> Option<String> {
    laravel::config()
        .section::<Landbase>()
        .api_key
        .clone()
        .filter(|key| !key.trim().is_empty())
        .or_else(|| fs::read_to_string(KEY_FILE_PATH).ok())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
}

pub fn resolve_api_url() -> String {
    laravel::config()
        .section::<Landbase>()
        .api_url
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(DEFAULT_API_URL)
        .to_string()
}

pub fn is_configured() -> bool {
    resolve_api_key().is_some()
}

pub fn save_api_key(key: &str) -> std::io::Result<()> {
    let path = PathBuf::from(KEY_FILE_PATH);
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    fs::write(&path, key.trim())?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let perms = fs::Permissions::from_mode(0o600);
        fs::set_permissions(&path, perms)?;
    }
    Ok(())
}

/// Whether extraction will send document text to Landbase.
pub fn is_live(settings: &WorkspaceSettings) -> bool {
    outbound::allows(settings, Service::Landbase) && is_configured()
}

pub async fn extract_live(
    settings: &WorkspaceSettings,
    text: &str,
    template: &SchemaTemplate,
) -> Result<Vec<PreviewFieldResult>, String> {
    let request = outbound::post(settings, Service::Landbase, &resolve_api_url())?;
    let api_key = resolve_api_key().ok_or_else(|| "LANDBASE_API_KEY is not configured".to_string())?;

    let mut schema = Map::new();
    for field in &template.fields {
        schema.insert(
            field.key.clone(),
            json!({
                "type": field.data_type,
                "description": field.prompt,
                "required": field.required,
            }),
        );
    }

    let payload = json!({
        "model": "landmark-1",
        "text": text,
        "schema": schema,
    });

    let response = request
        .token(&api_key)
        .accept_json()
        .json(payload)
        .await
        .map_err(|err| format!("Landbase request failed: {err}"))?;

    if !response.successful() {
        return Err(format!(
            "Landbase API returned HTTP {}: {}",
            response.status(),
            truncate_on_char_boundary(&response.text(), 280)
        ));
    }

    let body: Value = response
        .json()
        .map_err(|err| format!("Invalid JSON from Landbase API: {err}"))?;

    let field_map = body
        .get("fields")
        .or_else(|| body.get("data"))
        .or_else(|| body.get("result"))
        .unwrap_or(&body);

    let mut results = Vec::with_capacity(template.fields.len());
    for spec in &template.fields {
        let entry = field_map.get(&spec.key);
        let (raw, confidence, explicit_start, explicit_end) = match entry {
            Some(Value::Object(obj)) => {
                let val = obj
                    .get("value")
                    .or_else(|| obj.get("text"))
                    .and_then(Value::as_str)
                    .unwrap_or("")
                    .to_string();
                let conf = obj
                    .get("confidence")
                    .and_then(Value::as_f64)
                    .map(|c| c as f32)
                    .unwrap_or(0.95);
                let start = obj
                    .get("char_start")
                    .or_else(|| obj.get("start"))
                    .and_then(Value::as_u64)
                    .map(|n| n as usize);
                let end = obj
                    .get("char_end")
                    .or_else(|| obj.get("end"))
                    .and_then(Value::as_u64)
                    .map(|n| n as usize);
                (val, conf, start, end)
            }
            Some(Value::String(s)) => (s.clone(), 0.95, None, None),
            Some(Value::Number(n)) => (n.to_string(), 0.95, None, None),
            Some(Value::Bool(b)) => (if *b { "Yes" } else { "No" }.into(), 0.95, None, None),
            _ => (String::new(), 0.0, None, None),
        };

        let found = !raw.trim().is_empty();
        let (char_start, char_end) = match (explicit_start, explicit_end) {
            (Some(s), Some(e)) if e > s => (s, e),
            _ if found => find_case_insensitive_span(text, &raw)
                .map(|(bs, be)| (byte_to_char_offset(text, bs), byte_to_char_offset(text, be)))
                .unwrap_or((0, 0)),
            _ => (0, 0),
        };

        results.push(PreviewFieldResult {
            field_key: spec.key.clone(),
            field_label: spec.label.clone(),
            data_type: spec.data_type.clone(),
            value_raw: raw.clone(),
            value_normalized: if found { raw } else { "Not found".into() },
            char_start,
            char_end,
            page_number: 1,
            confidence,
            origin: "landmark1".into(),
            found,
        });
    }

    Ok(results)
}

pub async fn preview_extraction_live(
    db: &LanceLensDatabase,
    template_id: &str,
    max_docs: usize,
) -> (LandmarkPreviewResponse, Option<String>) {
    let mut preview = preview_extraction(db, template_id, max_docs);
    if !is_live(&db.settings) {
        return (preview, None);
    }

    let template = find_template(template_id);
    let mut first_error = None;
    let mut any_live_success = false;

    for doc in &mut preview.docs {
        match extract_live(&db.settings, &doc.snippet_text, &template).await {
            Ok(fields) => {
                doc.fields = fields;
                any_live_success = true;
            }
            Err(err) => {
                if first_error.is_none() {
                    first_error = Some(err);
                }
            }
        }
    }

    preview.landbase_configured = true;
    preview.origin = if any_live_success {
        "landmark1".into()
    } else {
        "simulated_preview".into()
    };

    (preview, first_error)
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatchRunResult {
    pub template_id: String,
    pub docs_processed: usize,
    pub fields_written: usize,
    pub fields_preserved_human: usize,
    pub origin: String,
    pub table_version: u64,
    pub error: Option<String>,
}

pub async fn run_full_collection(db: &mut LanceLensDatabase, template_id: &str) -> BatchRunResult {
    let template = find_template(template_id);
    let live = is_live(&db.settings);
    let threshold = db.settings.confidence_threshold;

    let mut docs_processed = 0_usize;
    let mut fields_written = 0_usize;
    let mut fields_preserved_human = 0_usize;
    let mut any_live_success = false;
    let mut first_error: Option<String> = None;

    let doc_snapshots: Vec<SourceDocument> = db.sources.clone();

    for (idx, doc) in doc_snapshots.iter().enumerate() {
        let mut doc_live_succeeded = false;
        let extracted_fields = if live {
            match extract_live(&db.settings, &doc.full_text, &template).await {
                Ok(fields) => {
                    doc_live_succeeded = true;
                    any_live_success = true;
                    fields
                }
                Err(err) => {
                    if first_error.is_none() {
                        first_error = Some(err);
                    }
                    template
                        .fields
                        .iter()
                        .map(|spec| extract_preview_field(db, doc, spec, "deterministic"))
                        .collect()
                }
            }
        } else {
            template
                .fields
                .iter()
                .map(|spec| extract_preview_field(db, doc, spec, "deterministic"))
                .collect()
        };

        for field in extracted_fields {
            if !field.found {
                continue;
            }

            if let Some(existing_pos) = db
                .extractions
                .iter()
                .position(|f| f.doc_id == doc.doc_id && f.field_key == field.field_key)
            {
                let existing_status = &db.extractions[existing_pos].review_status;
                if matches!(existing_status, ReviewStatus::Approved | ReviewStatus::Overridden) {
                    fields_preserved_human += 1;
                    continue;
                }

                let new_field = build_extracted_field(doc, field, doc_live_succeeded, threshold);
                db.extractions[existing_pos] = new_field;
            } else {
                let new_field = build_extracted_field(doc, field, doc_live_succeeded, threshold);
                db.extractions.push(new_field);
            }
            fields_written += 1;
        }

        let has_needs_review = db
            .extractions
            .iter()
            .any(|f| f.doc_id == doc.doc_id && f.review_status == ReviewStatus::NeedsReview);

        if let Some(source) = db.sources.get_mut(idx) {
            if doc_live_succeeded {
                source.parse_level = ParseLevel::Level2Landmark;
            }
            source.status = if has_needs_review {
                SourceStatus::ReviewNeeded
            } else {
                SourceStatus::Indexed
            };
        }

        docs_processed += 1;
    }

    db.table_version += 1;

    BatchRunResult {
        template_id: template.id,
        docs_processed,
        fields_written,
        fields_preserved_human,
        origin: if any_live_success {
            "landmark1".into()
        } else {
            "deterministic".into()
        },
        table_version: db.table_version,
        error: first_error,
    }
}

fn build_extracted_field(
    doc: &SourceDocument,
    field: PreviewFieldResult,
    doc_live_succeeded: bool,
    threshold: f32,
) -> ExtractedField {
    let origin = if doc_live_succeeded && field.origin == "landmark1" {
        ExtractionOrigin::Landmark1
    } else {
        ExtractionOrigin::Deterministic
    };
    let review_status = if field.confidence < threshold {
        ReviewStatus::NeedsReview
    } else {
        ReviewStatus::AutoApproved
    };
    let numeric_value = if field.data_type == "currency" || field.data_type == "number" {
        parse_numeric_value(&field.value_normalized).or_else(|| parse_numeric_value(&field.value_raw))
    } else {
        None
    };

    ExtractedField {
        extraction_id: format!("{}-{}", doc.doc_id, field.field_key),
        doc_id: doc.doc_id.clone(),
        filename: doc.filename.clone(),
        field_key: field.field_key,
        field_label: field.field_label,
        value_raw: field.value_raw,
        value_normalized: field.value_normalized,
        numeric_value,
        data_type: field.data_type,
        page_number: field.page_number,
        char_start: field.char_start,
        char_end: field.char_end,
        confidence: field.confidence,
        origin,
        review_status,
        reviewed_by: None,
        reviewed_at: None,
        conflict_note: None,
    }
}

fn parse_numeric_value(raw: &str) -> Option<f64> {
    let cleaned: String = raw
        .chars()
        .filter(|c| c.is_ascii_digit() || *c == '.' || *c == '-')
        .collect();
    if cleaned.is_empty() {
        return None;
    }
    cleaned.parse::<f64>().ok()
}

pub const INPUT_RATE_PER_MILLION_USD: f64 = 0.042;
pub const OUTPUT_RATE_PER_MILLION_USD: f64 = 0.0;
pub const DEFAULT_PREVIEW_DOCS: usize = 3;
const MAX_SNIPPET_CHARS: usize = 1_400;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SchemaFieldSpec {
    pub key: String,
    pub label: String,
    pub data_type: String,
    pub prompt: String,
    pub required: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SchemaTemplate {
    pub id: String,
    pub name: String,
    pub description: String,
    pub category: String,
    #[serde(default)]
    pub is_custom: bool,
    pub fields: Vec<SchemaFieldSpec>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PreviewFieldResult {
    pub field_key: String,
    pub field_label: String,
    pub data_type: String,
    pub value_raw: String,
    pub value_normalized: String,
    pub char_start: usize,
    pub char_end: usize,
    pub page_number: usize,
    pub confidence: f32,
    pub origin: String,
    pub found: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PreviewDocResult {
    pub doc_id: String,
    pub filename: String,
    pub source_type: String,
    pub char_count: usize,
    pub estimated_tokens: usize,
    pub snippet_text: String,
    pub fields: Vec<PreviewFieldResult>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LandmarkPreviewResponse {
    pub template_id: String,
    pub template_name: String,
    pub origin: String,
    pub landbase_configured: bool,
    pub docs_previewed: usize,
    pub total_collection_docs: usize,
    pub input_rate_per_million_usd: f64,
    pub output_rate_per_million_usd: f64,
    pub preview_input_tokens: usize,
    pub preview_cost_usd: f64,
    pub collection_input_tokens: usize,
    pub collection_cost_usd: f64,
    pub docs: Vec<PreviewDocResult>,
}

pub fn estimate_input_tokens(total_chars: usize) -> usize {
    if total_chars == 0 {
        return 0;
    }
    ((total_chars as f64) / 4.0).ceil() as usize
}

pub fn estimate_cost_usd(total_chars: usize) -> f64 {
    let input_tokens = (total_chars as f64) / 4.0;
    (input_tokens / 1_000_000.0) * INPUT_RATE_PER_MILLION_USD
}

pub fn starter_templates() -> Vec<SchemaTemplate> {
    vec![
        SchemaTemplate {
            id: "saas_contract".into(),
            name: "SaaS Contract".into(),
            description: "Extract commercial terms, renewal risk, payment cadence, and liability caps from MSAs and order forms.".into(),
            category: "Legal & Procurement".into(),
            is_custom: false,
            fields: vec![
                SchemaFieldSpec {
                    key: "vendor".into(),
                    label: "Vendor".into(),
                    data_type: "string".into(),
                    prompt: "Legal name of the software vendor, supplier, or service provider.".into(),
                    required: true,
                },
                SchemaFieldSpec {
                    key: "annual_value".into(),
                    label: "Annual Value".into(),
                    data_type: "currency".into(),
                    prompt: "Primary annual subscription fee, ACV, or total annual commitment in USD.".into(),
                    required: true,
                },
                SchemaFieldSpec {
                    key: "renewal_date".into(),
                    label: "Renewal Date".into(),
                    data_type: "date".into(),
                    prompt: "ISO date (YYYY-MM-DD) when the current initial or renewal term expires.".into(),
                    required: true,
                },
                SchemaFieldSpec {
                    key: "auto_renew".into(),
                    label: "Auto-Renew".into(),
                    data_type: "bool".into(),
                    prompt: "Whether the agreement automatically renews unless opt-out notice is sent.".into(),
                    required: true,
                },
                SchemaFieldSpec {
                    key: "liability_cap".into(),
                    label: "Liability Cap".into(),
                    data_type: "string".into(),
                    prompt: "Aggregate limitation of liability multiple (e.g., 1x or 2x annual fees).".into(),
                    required: false,
                },
                SchemaFieldSpec {
                    key: "payment_terms".into(),
                    label: "Payment Terms".into(),
                    data_type: "string".into(),
                    prompt: "Net invoice payment window such as Net 15, Net 30, Net 45, or Net 60.".into(),
                    required: false,
                },
            ],
        },
        SchemaTemplate {
            id: "invoice_po".into(),
            name: "Invoice / PO".into(),
            description: "Capture payable totals, due windows, billing schedules, and order references across purchase documents.".into(),
            category: "Finance Ops".into(),
            is_custom: false,
            fields: vec![
                SchemaFieldSpec {
                    key: "vendor".into(),
                    label: "Vendor".into(),
                    data_type: "string".into(),
                    prompt: "Payee or vendor entity issuing the invoice or order form.".into(),
                    required: true,
                },
                SchemaFieldSpec {
                    key: "annual_value".into(),
                    label: "Total Amount".into(),
                    data_type: "currency".into(),
                    prompt: "Headline dollar amount committed or invoiced on the document.".into(),
                    required: true,
                },
                SchemaFieldSpec {
                    key: "payment_terms".into(),
                    label: "Payment Terms".into(),
                    data_type: "string".into(),
                    prompt: "Invoice settlement terms (e.g., Net 30, Net 45, Net 60).".into(),
                    required: true,
                },
                SchemaFieldSpec {
                    key: "billing_cadence".into(),
                    label: "Billing Cadence".into(),
                    data_type: "string".into(),
                    prompt: "Frequency of billing such as annually, quarterly, or monthly.".into(),
                    required: false,
                },
                SchemaFieldSpec {
                    key: "renewal_date".into(),
                    label: "Term / Due Date".into(),
                    data_type: "date".into(),
                    prompt: "Target expiration, renewal, or settlement date in YYYY-MM-DD format.".into(),
                    required: false,
                },
            ],
        },
        SchemaTemplate {
            id: "vendor_dpa".into(),
            name: "Vendor Security DPA".into(),
            description: "Audit provider obligations, breach liability multiples, renewal windows, and notice clauses in DPAs.".into(),
            category: "Security & Privacy".into(),
            is_custom: false,
            fields: vec![
                SchemaFieldSpec {
                    key: "vendor".into(),
                    label: "Provider".into(),
                    data_type: "string".into(),
                    prompt: "Data processor, security vendor, or service provider named in the addendum.".into(),
                    required: true,
                },
                SchemaFieldSpec {
                    key: "liability_cap".into(),
                    label: "Liability Cap".into(),
                    data_type: "string".into(),
                    prompt: "Maximum liability multiple for security breach, indemnification, or claims.".into(),
                    required: true,
                },
                SchemaFieldSpec {
                    key: "notice_window".into(),
                    label: "Notice Window".into(),
                    data_type: "string".into(),
                    prompt: "Required advance cancellation or opt-out notice period (e.g., 60 days).".into(),
                    required: false,
                },
                SchemaFieldSpec {
                    key: "security_scope".into(),
                    label: "Security Scope".into(),
                    data_type: "string".into(),
                    prompt: "Clause describing confidentiality, breach, or data protection coverage.".into(),
                    required: false,
                },
                SchemaFieldSpec {
                    key: "renewal_date".into(),
                    label: "Term End Date".into(),
                    data_type: "date".into(),
                    prompt: "Date when the current DPA or covered order term concludes.".into(),
                    required: false,
                },
            ],
        },
        SchemaTemplate {
            id: "employment_agreement".into(),
            name: "Employment Agreement".into(),
            description: "Pull base compensation, equity grants, notice periods, and renewal or start dates from offer letters.".into(),
            category: "People & HR".into(),
            is_custom: false,
            fields: vec![
                SchemaFieldSpec {
                    key: "vendor".into(),
                    label: "Employer / Entity".into(),
                    data_type: "string".into(),
                    prompt: "Legal employing entity issuing the agreement or offer letter.".into(),
                    required: true,
                },
                SchemaFieldSpec {
                    key: "annual_value".into(),
                    label: "Base Salary".into(),
                    data_type: "currency".into(),
                    prompt: "Annual base salary or guaranteed cash compensation in USD.".into(),
                    required: true,
                },
                SchemaFieldSpec {
                    key: "renewal_date".into(),
                    label: "Start / Vest Date".into(),
                    data_type: "date".into(),
                    prompt: "Employment start date or initial cliff vesting date (YYYY-MM-DD).".into(),
                    required: true,
                },
                SchemaFieldSpec {
                    key: "notice_window".into(),
                    label: "Notice Period".into(),
                    data_type: "string".into(),
                    prompt: "Required termination or resignation notice period (e.g., 30 days).".into(),
                    required: false,
                },
            ],
        },
        SchemaTemplate {
            id: "commercial_lease".into(),
            name: "Commercial Lease".into(),
            description: "Extract annual rent commitments, lease expirations, auto-extension terms, and payment schedules.".into(),
            category: "Real Estate & Ops".into(),
            is_custom: false,
            fields: vec![
                SchemaFieldSpec {
                    key: "vendor".into(),
                    label: "Landlord".into(),
                    data_type: "string".into(),
                    prompt: "Legal landlord or property management entity on the lease.".into(),
                    required: true,
                },
                SchemaFieldSpec {
                    key: "annual_value".into(),
                    label: "Annual Rent".into(),
                    data_type: "currency".into(),
                    prompt: "Total annual base rent commitment in USD.".into(),
                    required: true,
                },
                SchemaFieldSpec {
                    key: "renewal_date".into(),
                    label: "Lease Expiration".into(),
                    data_type: "date".into(),
                    prompt: "Expiration date of the current lease term (YYYY-MM-DD).".into(),
                    required: true,
                },
                SchemaFieldSpec {
                    key: "auto_renew".into(),
                    label: "Auto-Extension".into(),
                    data_type: "bool".into(),
                    prompt: "Whether the lease automatically renews or extends without notice.".into(),
                    required: false,
                },
                SchemaFieldSpec {
                    key: "notice_window".into(),
                    label: "Opt-Out Notice".into(),
                    data_type: "string".into(),
                    prompt: "Advance notice window required to decline renewal.".into(),
                    required: false,
                },
            ],
        },
        SchemaTemplate {
            id: "earnings_filing".into(),
            name: "Research / Earnings Filing".into(),
            description: "Extract key revenue figures, reporting dates, billing cadence, and risk clause highlights.".into(),
            category: "Investment Research".into(),
            is_custom: false,
            fields: vec![
                SchemaFieldSpec {
                    key: "vendor".into(),
                    label: "Issuer / Company".into(),
                    data_type: "string".into(),
                    prompt: "Company or issuer covered by the filing or research report.".into(),
                    required: true,
                },
                SchemaFieldSpec {
                    key: "annual_value".into(),
                    label: "Key Metric ($)".into(),
                    data_type: "currency".into(),
                    prompt: "Headline ARR, revenue, or annual commitment figure cited.".into(),
                    required: true,
                },
                SchemaFieldSpec {
                    key: "renewal_date".into(),
                    label: "Period End Date".into(),
                    data_type: "date".into(),
                    prompt: "Reporting period end or target date (YYYY-MM-DD).".into(),
                    required: false,
                },
                SchemaFieldSpec {
                    key: "billing_cadence".into(),
                    label: "Cadence".into(),
                    data_type: "string".into(),
                    prompt: "Reporting or billing frequency (annual, quarterly, monthly).".into(),
                    required: false,
                },
            ],
        },
    ]
}

pub fn load_all_templates() -> Vec<SchemaTemplate> {
    let mut templates = starter_templates();
    if let Ok(raw) = fs::read_to_string(CUSTOM_TEMPLATES_PATH)
        && let Ok(mut custom) = serde_json::from_str::<Vec<SchemaTemplate>>(&raw)
    {
        for t in &mut custom {
            t.is_custom = true;
        }
        templates.extend(custom);
    }
    templates
}

pub fn save_custom_template(mut template: SchemaTemplate) -> std::io::Result<SchemaTemplate> {
    let path = PathBuf::from(CUSTOM_TEMPLATES_PATH);
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    let mut custom: Vec<SchemaTemplate> = fs::read_to_string(&path)
        .ok()
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_default();

    template.is_custom = true;
    custom.retain(|t| t.id != template.id);
    custom.insert(0, template.clone());

    let json = serde_json::to_string_pretty(&custom).expect("serialize custom templates");
    fs::write(path, json)?;
    Ok(template)
}

pub fn delete_custom_template(template_id: &str) -> std::io::Result<bool> {
    let path = PathBuf::from(CUSTOM_TEMPLATES_PATH);
    let mut custom: Vec<SchemaTemplate> = fs::read_to_string(&path)
        .ok()
        .and_then(|raw| serde_json::from_str(&raw).ok())
        .unwrap_or_default();

    let before = custom.len();
    custom.retain(|t| t.id != template_id);
    if custom.len() == before {
        return Ok(false);
    }

    let json = serde_json::to_string_pretty(&custom).expect("serialize custom templates");
    fs::write(path, json)?;
    Ok(true)
}

pub fn find_template(template_id: &str) -> SchemaTemplate {
    let templates = load_all_templates();
    templates
        .iter()
        .find(|t| t.id == template_id)
        .cloned()
        .unwrap_or_else(|| templates.into_iter().next().expect("starter templates non-empty"))
}

pub fn preview_extraction(db: &LanceLensDatabase, template_id: &str, max_docs: usize) -> LandmarkPreviewResponse {
    let template = find_template(template_id);
    let limit = if max_docs == 0 { DEFAULT_PREVIEW_DOCS } else { max_docs };
    let origin = "simulated_preview";

    let preview_sources: Vec<&SourceDocument> = db.sources.iter().take(limit).collect();
    let mut preview_chars = 0_usize;
    let mut docs = Vec::with_capacity(preview_sources.len());

    for doc in &preview_sources {
        let doc_chars = doc.full_text.chars().count();
        preview_chars += doc_chars;

        let snippet_text = truncate_on_char_boundary(&doc.full_text, MAX_SNIPPET_CHARS);
        let fields = template
            .fields
            .iter()
            .map(|spec| extract_preview_field(db, doc, spec, origin))
            .collect();

        docs.push(PreviewDocResult {
            doc_id: doc.doc_id.clone(),
            filename: doc.filename.clone(),
            source_type: doc.source_type.clone(),
            char_count: doc_chars,
            estimated_tokens: estimate_input_tokens(doc_chars),
            snippet_text,
            fields,
        });
    }

    let collection_chars: usize = db.sources.iter().map(|s| s.full_text.chars().count()).sum();

    LandmarkPreviewResponse {
        template_id: template.id,
        template_name: template.name,
        origin: origin.into(),
        landbase_configured: db.settings.landbase_configured,
        docs_previewed: docs.len(),
        total_collection_docs: db.sources.len(),
        input_rate_per_million_usd: INPUT_RATE_PER_MILLION_USD,
        output_rate_per_million_usd: OUTPUT_RATE_PER_MILLION_USD,
        preview_input_tokens: estimate_input_tokens(preview_chars),
        preview_cost_usd: estimate_cost_usd(preview_chars),
        collection_input_tokens: estimate_input_tokens(collection_chars),
        collection_cost_usd: estimate_cost_usd(collection_chars),
        docs,
    }
}

fn extract_preview_field(
    db: &LanceLensDatabase,
    doc: &SourceDocument,
    spec: &SchemaFieldSpec,
    origin: &str,
) -> PreviewFieldResult {
    let text = truncate_on_char_boundary(&doc.full_text, MAX_SNIPPET_CHARS);

    if let Some(existing) = db
        .extractions
        .iter()
        .find(|f| f.doc_id == doc.doc_id && f.field_key == spec.key)
        && let Some((byte_start, byte_end)) = find_exact_bytes(&text, &existing.value_raw)
    {
        return PreviewFieldResult {
            field_key: spec.key.clone(),
            field_label: spec.label.clone(),
            data_type: spec.data_type.clone(),
            value_raw: text[byte_start..byte_end].to_string(),
            value_normalized: existing.value_normalized.clone(),
            char_start: byte_to_char_offset(&text, byte_start),
            char_end: byte_to_char_offset(&text, byte_end),
            page_number: existing.page_number,
            confidence: existing.confidence,
            origin: origin.into(),
            found: true,
        };
    }

    if let Some((byte_start, byte_end, normalized, confidence)) = match_field_in_text(&text, &spec.key) {
        let raw = text[byte_start..byte_end].to_string();
        return PreviewFieldResult {
            field_key: spec.key.clone(),
            field_label: spec.label.clone(),
            data_type: spec.data_type.clone(),
            value_raw: raw,
            value_normalized: normalized,
            char_start: byte_to_char_offset(&text, byte_start),
            char_end: byte_to_char_offset(&text, byte_end),
            page_number: 1,
            confidence,
            origin: origin.into(),
            found: true,
        };
    }

    PreviewFieldResult {
        field_key: spec.key.clone(),
        field_label: spec.label.clone(),
        data_type: spec.data_type.clone(),
        value_raw: String::new(),
        value_normalized: "Not found".into(),
        char_start: 0,
        char_end: 0,
        page_number: 1,
        confidence: 0.0,
        origin: origin.into(),
        found: false,
    }
}

fn match_field_in_text(text: &str, field_key: &str) -> Option<(usize, usize, String, f32)> {
    match field_key {
        "billing_cadence" => {
            for (needle, label, conf) in [
                ("billed annually", "Annual", 0.94_f32),
                ("invoiced annually", "Annual", 0.94_f32),
                ("paid quarterly", "Quarterly", 0.93_f32),
                ("billed monthly", "Monthly", 0.93_f32),
                ("annual commitment", "Annual", 0.87_f32),
                ("annual subscription", "Annual", 0.89_f32),
            ] {
                if let Some(span) = find_case_insensitive_span(text, needle) {
                    return Some((span.0, span.1, label.into(), conf));
                }
            }
            None
        }
        "notice_window" => {
            for (needle, label) in [
                ("60 days prior", "60 days"),
                ("30 days opt-out", "30 days"),
                ("90 days prior", "90 days"),
            ] {
                if let Some(span) = find_case_insensitive_span(text, needle) {
                    return Some((span.0, span.1, label.into(), 0.92));
                }
            }
            if let Some(span) = find_case_insensitive_span(text, "mutually executed order form") {
                return Some((span.0, span.1, "Written order form".into(), 0.84));
            }
            None
        }
        "security_scope" => {
            for (needle, label) in [
                ("security breach and confidentiality", "Breach & Confidentiality"),
                ("data protection", "Data Protection"),
                ("limitation of liability", "Liability Terms"),
                ("applicable order form", "Order Form Scope"),
            ] {
                if let Some(span) = find_case_insensitive_span(text, needle) {
                    return Some((span.0, span.1, label.into(), 0.88));
                }
            }
            None
        }
        "payment_terms" => {
            for term in ["Net 15", "Net 30", "Net 45", "Net 60"] {
                if let Some(span) = find_case_insensitive_span(text, term) {
                    return Some((span.0, span.1, term.into(), 0.95));
                }
            }
            None
        }
        "annual_value" => {
            let start = text.find('$')?;
            let rest = &text[start + 1..];
            let mut len = 0;
            for ch in rest.chars() {
                if ch.is_ascii_digit() || ch == ',' || ch == '.' {
                    len += ch.len_utf8();
                } else {
                    break;
                }
            }
            if len == 0 {
                return None;
            }
            let end = start + 1 + len;
            Some((start, end, text[start..end].to_string(), 0.91))
        }
        "renewal_date" => {
            let bytes = text.as_bytes();
            if bytes.len() < 10 {
                return None;
            }
            for i in 0..=bytes.len() - 10 {
                let s = &bytes[i..i + 10];
                let is_iso = s[0..4].iter().all(|b| b.is_ascii_digit())
                    && s[4] == b'-'
                    && s[5..7].iter().all(|b| b.is_ascii_digit())
                    && s[7] == b'-'
                    && s[8..10].iter().all(|b| b.is_ascii_digit());
                if is_iso {
                    return Some((i, i + 10, text[i..i + 10].to_string(), 0.9));
                }
            }
            None
        }
        "liability_cap" => {
            for cap in ["0.5x annual fees", "1x annual fees", "2x annual fees", "3x annual fees"] {
                if let Some(span) = find_case_insensitive_span(text, cap) {
                    return Some((span.0, span.1, cap.into(), 0.91));
                }
            }
            None
        }
        "auto_renew" => {
            for (needle, norm) in [
                ("automatically renew", "Yes"),
                ("automatically renews", "Yes"),
                ("auto-renewal: yes", "Yes"),
                ("no automatic renewal", "No"),
                ("auto-renew: no", "No"),
            ] {
                if let Some(span) = find_case_insensitive_span(text, needle) {
                    return Some((span.0, span.1, norm.into(), 0.92));
                }
            }
            None
        }
        _ => None,
    }
}

fn find_exact_bytes(haystack: &str, needle: &str) -> Option<(usize, usize)> {
    if needle.is_empty() {
        return None;
    }
    let start = haystack.find(needle)?;
    Some((start, start + needle.len()))
}

fn find_case_insensitive_span(haystack: &str, needle: &str) -> Option<(usize, usize)> {
    let lower_hay = haystack.to_lowercase();
    let lower_needle = needle.to_lowercase();
    let byte_start = lower_hay.find(&lower_needle)?;
    let byte_end = byte_start + lower_needle.len();
    if haystack.is_char_boundary(byte_start) && haystack.is_char_boundary(byte_end) {
        Some((byte_start, byte_end))
    } else {
        None
    }
}

fn byte_to_char_offset(text: &str, byte_idx: usize) -> usize {
    text[..byte_idx.min(text.len())].chars().count()
}

fn truncate_on_char_boundary(text: &str, max_chars: usize) -> String {
    if text.chars().count() <= max_chars {
        return text.to_string();
    }
    text.chars().take(max_chars).collect()
}
