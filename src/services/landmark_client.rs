//! Landbase's `POST /inference/extractions`, documented at
//! <https://landmark.landbase.com/docs/reference/endpoints.md>.

use laravel::prelude::*;
use serde::Deserialize;
use serde_json::{Map, Value, json};

use crate::services::landmark::{
    PreviewFieldResult, SchemaFieldSpec, SchemaTemplate, resolve_api_key, resolve_api_url,
};
use crate::services::outbound::{self, Service};
use crate::support::lancelens::WorkspaceSettings;

const MODEL: &str = "landmark-1";
const KEY_TEST_TEXT: &str = "Vendor: Acme Test. Annual Fee: $10,000. Renewal Date: 2027-01-01.";

#[derive(Deserialize)]
struct Extraction {
    answers: Map<String, Value>,
}

#[derive(Deserialize)]
struct Answer {
    status: Status,
    value: Value,
    confidence: Option<f32>,
    span: Option<(usize, usize)>,
    binding: Binding,
}

#[derive(Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
enum Status {
    Bound,
    Missing,
    Invalid,
    Ambiguous,
}

#[derive(Deserialize)]
struct Binding {
    #[serde(default)]
    candidates: Vec<Candidate>,
}

#[derive(Deserialize)]
struct Candidate {
    evidence: Option<Evidence>,
}

#[derive(Deserialize)]
struct Evidence {
    start_idx: usize,
    end_idx: usize,
}

pub async fn extract(
    settings: &WorkspaceSettings,
    text: &str,
    template: &SchemaTemplate,
) -> Result<Vec<PreviewFieldResult>, String> {
    let request = outbound::post(settings, Service::Landbase, &resolve_api_url())?;
    let api_key = resolve_api_key().ok_or("LANDBASE_API_KEY is not configured.")?;

    let fields: Map<String, Value> = template
        .fields
        .iter()
        .enumerate()
        .map(|(index, spec)| (request_name(index, spec), field_definition(spec)))
        .collect();

    // Landbase can take over five minutes, and a request that times out may still be charged.
    let response = request
        .timeout(330.seconds())
        .token(&api_key)
        .accept_json()
        .json(json!({ "model": MODEL, "state": text, "fields": fields }))
        .await
        .map_err(|err| format!("Landbase request failed: {err}"))?;

    if !response.successful() {
        return Err(describe_failure(response.status().as_u16(), &response.text()));
    }

    let extraction: Extraction = response
        .json()
        .map_err(|err| format!("Landbase sent an unexpected response: {err}"))?;

    template
        .fields
        .iter()
        .enumerate()
        .map(|(index, spec)| {
            let answer = extraction
                .answers
                .get(&request_name(index, spec))
                .ok_or_else(|| format!("Landbase sent no answer for {}.", spec.label))?;
            let answer = Answer::deserialize(answer)
                .map_err(|err| format!("Landbase sent an unexpected answer for {}: {err}", spec.label))?;
            read_answer(text, spec, answer)
        })
        .collect()
}

/// Passes only when the values and their positions in the built-in text come back correctly.
pub async fn test_key(settings: &WorkspaceSettings, template: &SchemaTemplate) -> Result<usize, String> {
    let fields = extract(settings, KEY_TEST_TEXT, template).await?;

    for (key, raw, normalized) in [
        ("vendor", "Acme Test", "Acme Test"),
        ("annual_value", "$10,000", "$10,000"),
        ("renewal_date", "2027-01-01", "2027-01-01"),
    ] {
        let matches = fields
            .iter()
            .any(|field| field.field_key == key && field.value_raw == raw && field.value_normalized == normalized);
        if !matches {
            return Err(format!(
                "Landbase answered, but did not find {raw} in the built-in test text."
            ));
        }
    }

    Ok(fields.iter().filter(|field| field.found).count())
}

/// Landbase only accepts names made of letters, digits and underscores.
fn request_name(index: usize, spec: &SchemaFieldSpec) -> String {
    let valid = spec.key.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')
        && spec.key.starts_with(|c: char| c.is_ascii_alphabetic());
    if valid {
        spec.key.clone()
    } else {
        format!("field_{index}")
    }
}

fn field_definition(spec: &SchemaFieldSpec) -> Value {
    let prompt = if spec.prompt.trim().is_empty() {
        &spec.label
    } else {
        &spec.prompt
    };
    match spec.data_type.as_str() {
        "currency" | "number" => json!({ "type": "number", "instructions": prompt }),
        "date" => json!({ "type": "date", "instructions": prompt }),
        // There is no yes/no type, and a short quote can leave out the "not".
        "bool" => json!({
            "type": "text",
            "instructions": format!("Quote the complete sentence that answers this: {prompt}"),
        }),
        _ => json!({ "type": "text", "instructions": prompt }),
    }
}

fn read_answer(text: &str, spec: &SchemaFieldSpec, answer: Answer) -> Result<PreviewFieldResult, String> {
    let mut field = PreviewFieldResult {
        field_key: spec.key.clone(),
        field_label: spec.label.clone(),
        data_type: spec.data_type.clone(),
        value_raw: String::new(),
        value_normalized: "Not found".into(),
        char_start: 0,
        char_end: 0,
        page_number: 1,
        confidence: answer.confidence.unwrap_or(0.0),
        origin: "landmark1".into(),
        found: false,
        note: None,
    };

    let first_evidence = answer
        .binding
        .candidates
        .iter()
        .find_map(|candidate| candidate.evidence.as_ref())
        .map(|evidence| (evidence.start_idx, evidence.end_idx));
    let span = answer.span.or(first_evidence);
    if answer.status == Status::Missing || (answer.value.is_null() && span.is_none()) {
        return Ok(field);
    }

    let (start, end) = span.ok_or_else(|| format!("Landbase gave no source position for {}.", spec.label))?;
    let quote = slice_chars(text, start, end).ok_or_else(|| {
        format!(
            "Landbase gave a source position outside the document for {}.",
            spec.label
        )
    })?;

    field.found = true;
    field.char_start = start;
    field.char_end = end;
    field.value_normalized = match &answer.value {
        Value::Null => quote.clone(),
        _ if spec.data_type == "bool" => if is_negated(&quote) { "No" } else { "Yes" }.into(),
        Value::Number(number) => display_number(number, &quote),
        Value::String(value) => value.clone(),
        other => return Err(format!("Landbase sent an unexpected value for {}: {other}", spec.label)),
    };
    field.note = if answer.value.is_null() {
        Some(format!(
            "Landmark-1 found this text but could not read it as a {}.",
            spec.data_type
        ))
    } else if answer.status != Status::Bound {
        Some("Landmark-1 found more than one possible answer.".into())
    } else if spec.data_type == "bool" {
        Some("Yes or No was worked out from the quoted sentence.".into())
    } else if answer.confidence.is_none() {
        Some("Landmark-1 gave no confidence score.".into())
    } else {
        None
    };
    field.value_raw = quote;

    Ok(field)
}

/// Landbase counts Unicode characters, not bytes.
fn slice_chars(text: &str, start: usize, end: usize) -> Option<String> {
    if start >= end || end > text.chars().count() {
        return None;
    }
    Some(text.chars().skip(start).take(end - start).collect())
}

/// Keeps the document's own formatting, such as `$10,000`, when it means the same number.
fn display_number(number: &serde_json::Number, quote: &str) -> String {
    let plain: String = quote.chars().filter(|c| !matches!(c, '$' | ',' | ' ')).collect();
    if plain.parse::<f64>().ok() == number.as_f64() {
        quote.to_string()
    } else {
        number.to_string()
    }
}

fn is_negated(sentence: &str) -> bool {
    sentence
        .to_lowercase()
        .split(|c: char| !c.is_alphanumeric() && c != '\'' && c != '’')
        .any(|word| matches!(word, "not" | "no" | "never" | "cannot") || word.ends_with("n't") || word.ends_with("n’t"))
}

fn describe_failure(status: u16, body: &str) -> String {
    let advice = match status {
        401 => "The key was rejected. Check LANDBASE_API_KEY.",
        402 => "The Landmark balance is too low. Add funds in the Landbase Console.",
        403 => "This key is not allowed to run extractions. Use a Landmark key with \"Run extractions\" enabled.",
        413 => "The document is too large for Landmark-1.",
        429 => "Landbase is limiting requests. Wait a moment, then try again.",
        504 => "Landbase timed out. The request may still be charged, so check usage before trying again.",
        _ => "",
    };
    let body: String = body.chars().take(280).collect();
    format!("Landbase returned HTTP {status}. {advice} {body}")
}
