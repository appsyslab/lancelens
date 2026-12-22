use sha2::{Digest, Sha256};

use crate::support::lancelens::{
    DocumentChunk, ExtractedField, ExtractionOrigin, INLINE_MAX_BYTES, ReviewStatus, StorageMode,
};

pub fn content_hash(bytes: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(bytes);
    hex::encode(hasher.finalize())
}

pub fn storage_mode_for(size_bytes: u64) -> StorageMode {
    if size_bytes < INLINE_MAX_BYTES {
        StorageMode::Inline
    } else {
        StorageMode::UriRef
    }
}

pub fn estimate_landmark_cost_usd(total_chars: usize) -> f64 {
    let approx_input_tokens = (total_chars as f64 / 4.0).max(1.0);
    (approx_input_tokens / 1_000_000.0) * 0.042
}

/// Stored positions count Unicode characters, not bytes.
pub fn char_offset(text: &str, byte_idx: usize) -> usize {
    text[..byte_idx].chars().count()
}

pub fn chunk_text(doc_id: &str, filename: &str, text: &str, max_chars: usize) -> Vec<DocumentChunk> {
    let mut chunks = Vec::new();
    let mut cursor = 0;
    let mut chars_before = 0;
    let mut idx = 1;
    let len = text.len();

    while cursor < len {
        let mut end = (cursor + max_chars).min(len);
        while end < len && !text.is_char_boundary(end) {
            end += 1;
        }
        if end < len
            && let Some(rel_break) = text[cursor..end].rfind("\n\n")
            && rel_break > max_chars / 3
        {
            end = cursor + rel_break;
        }
        let untrimmed = &text[cursor..end];
        let slice = untrimmed.trim();
        let leading = untrimmed.chars().take_while(|c| c.is_whitespace()).count();
        let char_start = chars_before + leading;
        if !slice.is_empty() {
            chunks.push(DocumentChunk {
                chunk_id: format!("{doc_id}-c{idx}"),
                doc_id: doc_id.to_string(),
                filename: filename.to_string(),
                page_number: (idx / 2).max(1),
                char_start,
                char_end: char_start + slice.chars().count(),
                text: slice.to_string(),
            });
            idx += 1;
        }
        chars_before += untrimmed.chars().count();
        cursor = end;
        while cursor < len && text[cursor..].starts_with(char::is_whitespace) {
            let ch_len = text[cursor..].chars().next().map_or(1, char::len_utf8);
            cursor += ch_len;
            chars_before += 1;
        }
    }

    chunks
}

pub fn extract_deterministic_fields(doc_id: &str, filename: &str, text: &str, timestamp: &str) -> Vec<ExtractedField> {
    let mut fields = Vec::new();

    if let Some((start, end, raw)) = find_currency_span(text) {
        let num = parse_currency(&raw);
        fields.push(ExtractedField {
            extraction_id: format!("{doc_id}-annual_value"),
            doc_id: doc_id.to_string(),
            filename: filename.to_string(),
            field_key: "annual_value".into(),
            field_label: "Annual Value".into(),
            value_raw: raw.clone(),
            value_normalized: num.map(|v| format!("${v:.0}")).unwrap_or_else(|| raw.clone()),
            numeric_value: num,
            data_type: "currency".into(),
            page_number: 1,
            char_start: char_offset(text, start),
            char_end: char_offset(text, end),
            confidence: 0.91,
            origin: ExtractionOrigin::Deterministic,
            review_status: ReviewStatus::NeedsReview,
            reviewed_by: None,
            reviewed_at: Some(timestamp.to_string()),
            conflict_note: None,
            review_note: None,
        });
    }

    if let Some((start, end, raw)) = find_date_span(text) {
        fields.push(ExtractedField {
            extraction_id: format!("{doc_id}-renewal_date"),
            doc_id: doc_id.to_string(),
            filename: filename.to_string(),
            field_key: "renewal_date".into(),
            field_label: "Renewal Date".into(),
            value_raw: raw.clone(),
            value_normalized: raw,
            numeric_value: None,
            data_type: "date".into(),
            page_number: 1,
            char_start: char_offset(text, start),
            char_end: char_offset(text, end),
            confidence: 0.89,
            origin: ExtractionOrigin::Deterministic,
            review_status: ReviewStatus::NeedsReview,
            reviewed_by: None,
            reviewed_at: Some(timestamp.to_string()),
            conflict_note: None,
            review_note: None,
        });
    }

    fields.push(ExtractedField {
        extraction_id: format!("{doc_id}-vendor"),
        doc_id: doc_id.to_string(),
        filename: filename.to_string(),
        field_key: "vendor".into(),
        field_label: "Vendor".into(),
        value_raw: filename
            .trim_end_matches(".txt")
            .trim_end_matches(".md")
            .trim_end_matches(".pdf")
            .replace(['_', '-'], " "),
        value_normalized: filename
            .trim_end_matches(".txt")
            .trim_end_matches(".md")
            .trim_end_matches(".pdf")
            .replace(['_', '-'], " "),
        numeric_value: None,
        data_type: "string".into(),
        page_number: 1,
        char_start: 0,
        char_end: 0,
        confidence: 0.78,
        origin: ExtractionOrigin::Deterministic,
        review_status: ReviewStatus::NeedsReview,
        reviewed_by: None,
        reviewed_at: Some(timestamp.to_string()),
        conflict_note: None,
        review_note: None,
    });

    fields
}

fn find_currency_span(text: &str) -> Option<(usize, usize, String)> {
    let idx = text.find('$')?;
    let rest = &text[idx + 1..];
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
    let end = idx + 1 + len;
    Some((idx, end, text[idx..end].to_string()))
}

fn parse_currency(raw: &str) -> Option<f64> {
    raw.trim_start_matches('$').replace(',', "").parse::<f64>().ok()
}

fn find_date_span(text: &str) -> Option<(usize, usize, String)> {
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
            return Some((i, i + 10, text[i..i + 10].to_string()));
        }
    }
    None
}
