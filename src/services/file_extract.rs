use std::fs;
use std::path::PathBuf;
use std::process::Command;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

use crate::support::lancelens::INLINE_MAX_BYTES;

static TEMP_COUNTER: AtomicU64 = AtomicU64::new(0);

struct TempFile(PathBuf);

impl TempFile {
    fn write(prefix: &str, ext: &str, bytes: &[u8]) -> Option<Self> {
        let path = unique_temp_path(prefix, ext);
        fs::write(&path, bytes).ok()?;
        Some(Self(path))
    }
}

impl Drop for TempFile {
    fn drop(&mut self) {
        let _ = fs::remove_file(&self.0);
    }
}

struct TempDir(PathBuf);

impl TempDir {
    fn create(prefix: &str) -> Option<Self> {
        let path = unique_temp_path(prefix, "dir");
        fs::create_dir_all(&path).ok()?;
        Some(Self(path))
    }
}

impl Drop for TempDir {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

fn unique_temp_path(prefix: &str, ext: &str) -> PathBuf {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let pid = std::process::id();
    let seq = TEMP_COUNTER.fetch_add(1, Ordering::Relaxed);
    std::env::temp_dir().join(format!("lancelens-{prefix}-{pid}-{nanos}-{seq}.{ext}"))
}

#[derive(Debug, Clone)]
pub struct ExtractedFile {
    pub text: String,
    pub page_count: usize,
    pub mime_type: String,
    pub needs_ocr: bool,
    pub ocr_warning: Option<String>,
    pub byte_size: u64,
}

const SCANNED_PDF_WARNING: &str =
    "Image-only or scanned PDF detected — run OCR before Level 2 Landmark-1 extraction.";
const DOCX_ARCHIVE_WARNING: &str =
    "DOCX ZIP archive detected — full XML extraction requires an external unzip/DOCX step before Level 2 Landmark-1 extraction.";

pub fn is_inline_eligible(byte_size: u64) -> bool {
    byte_size < INLINE_MAX_BYTES
}

pub fn decode_base64(input: &str) -> Option<Vec<u8>> {
    let trimmed = input.trim();
    let data = if let Some(idx) = trimmed.find(";base64,") {
        &trimmed[idx + 8..]
    } else {
        trimmed
    };

    let mut out = Vec::with_capacity((data.len() * 3) / 4);
    let mut buf: u32 = 0;
    let mut bits: u8 = 0;

    for b in data.bytes() {
        let val = match b {
            b'A'..=b'Z' => b - b'A',
            b'a'..=b'z' => b - b'a' + 26,
            b'0'..=b'9' => b - b'0' + 52,
            b'+' | b'-' => 62,
            b'/' | b'_' => 63,
            b'=' => break,
            b'\r' | b'\n' | b' ' | b'\t' => continue,
            _ => return None,
        };
        buf = (buf << 6) | val as u32;
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            out.push(((buf >> bits) & 0xFF) as u8);
        }
    }

    Some(out)
}

pub fn extract_bytes(filename: &str, bytes: &[u8]) -> ExtractedFile {
    let byte_size = bytes.len() as u64;
    let ext = filename
        .rsplit('.')
        .next()
        .map(str::to_ascii_lowercase)
        .unwrap_or_default();

    let mime_type = mime_type_for(&ext).to_string();

    match ext.as_str() {
        "pdf" => extract_pdf(bytes, mime_type, byte_size),
        "docx" => extract_docx(bytes, mime_type, byte_size),
        "html" | "htm" => {
            let raw = String::from_utf8_lossy(bytes);
            let text = strip_html(&raw);
            let page_count = (text.len() / 1600).max(1);
            ExtractedFile {
                text,
                page_count,
                mime_type,
                needs_ocr: false,
                ocr_warning: None,
                byte_size,
            }
        }
        _ => {
            let text = String::from_utf8_lossy(bytes).trim().to_string();
            let page_count = (text.len() / 1600).max(1);
            ExtractedFile {
                text,
                page_count,
                mime_type,
                needs_ocr: false,
                ocr_warning: None,
                byte_size,
            }
        }
    }
}

fn mime_type_for(ext: &str) -> &'static str {
    match ext {
        "pdf" => "application/pdf",
        "docx" => "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "md" | "markdown" => "text/markdown",
        "csv" => "text/csv",
        "json" => "application/json",
        "html" | "htm" => "text/html",
        "txt" => "text/plain",
        _ => "application/octet-stream",
    }
}

fn extract_pdf(bytes: &[u8], mime_type: String, byte_size: u64) -> ExtractedFile {
    let page_count = count_pdf_pages(bytes).max(1);
    let mut text = extract_pdf_text_tokens(bytes);
    let mut needs_ocr = is_low_text_density(&text, page_count);

    if needs_ocr {
        if let Some(pdftotext_out) = extract_pdf_via_pdftotext(bytes) {
            if !is_low_text_density(&pdftotext_out, page_count)
                || readable_char_count(&pdftotext_out) > readable_char_count(&text)
            {
                text = pdftotext_out;
                needs_ocr = is_low_text_density(&text, page_count);
            }
        }
    }

    if needs_ocr {
        if let Some(ocr_out) = extract_pdf_via_tesseract(bytes) {
            if !is_low_text_density(&ocr_out, page_count)
                || readable_char_count(&ocr_out) > readable_char_count(&text)
            {
                text = ocr_out;
                needs_ocr = is_low_text_density(&text, page_count);
            }
        }
    }

    ExtractedFile {
        text,
        page_count,
        mime_type,
        needs_ocr,
        ocr_warning: needs_ocr.then(|| SCANNED_PDF_WARNING.to_string()),
        byte_size,
    }
}

fn readable_char_count(text: &str) -> usize {
    text.chars().filter(|c| !c.is_whitespace()).count()
}

fn is_low_text_density(text: &str, page_count: usize) -> bool {
    let readable_chars = readable_char_count(text);
    let chars_per_page = readable_chars as f64 / page_count.max(1) as f64;
    readable_chars < 40 || chars_per_page < 25.0
}

fn extract_pdf_via_pdftotext(bytes: &[u8]) -> Option<String> {
    let tmp = TempFile::write("pdf", "pdf", bytes)?;
    let output = Command::new("pdftotext")
        .arg(&tmp.0)
        .arg("-")
        .output()
        .ok()?;
    if !output.status.success() {
        return None;
    }
    let text = String::from_utf8_lossy(&output.stdout).trim().to_string();
    (!text.is_empty()).then_some(text)
}

fn extract_pdf_via_tesseract(bytes: &[u8]) -> Option<String> {
    let tmp_dir = TempDir::create("ocr")?;
    let pdf_path = tmp_dir.0.join("input.pdf");
    fs::write(&pdf_path, bytes).ok()?;

    let img_prefix = tmp_dir.0.join("page");
    let ppm_status = Command::new("pdftoppm")
        .arg("-png")
        .arg("-l")
        .arg("3")
        .arg(&pdf_path)
        .arg(&img_prefix)
        .output()
        .ok()?;
    if !ppm_status.status.success() {
        return None;
    }

    let mut page_images: Vec<PathBuf> = fs::read_dir(&tmp_dir.0)
        .ok()?
        .filter_map(Result::ok)
        .map(|entry| entry.path())
        .filter(|path| {
            path.extension()
                .and_then(|ext| ext.to_str())
                .is_some_and(|ext| ext.eq_ignore_ascii_case("png"))
        })
        .collect();
    page_images.sort();
    page_images.truncate(3);

    if page_images.is_empty() {
        return None;
    }

    let mut pages = Vec::new();
    for img_path in page_images {
        let ocr_output = match Command::new("tesseract")
            .arg(&img_path)
            .arg("stdout")
            .output()
        {
            Ok(out) => out,
            Err(_) => return None,
        };
        if ocr_output.status.success() {
            let page_text = String::from_utf8_lossy(&ocr_output.stdout)
                .trim()
                .to_string();
            if !page_text.is_empty() {
                pages.push(page_text);
            }
        }
    }

    let combined = pages.join("\n\n").trim().to_string();
    (!combined.is_empty()).then_some(combined)
}

fn count_pdf_pages(bytes: &[u8]) -> usize {
    let mut count = 0;
    let mut i = 0;
    while i + 5 < bytes.len() {
        if bytes[i..].starts_with(b"/Type") {
            let mut j = i + 5;
            while j < bytes.len() && bytes[j].is_ascii_whitespace() {
                j += 1;
            }
            if bytes[j..].starts_with(b"/Page") {
                let after = bytes.get(j + 5).copied().unwrap_or(b' ');
                if !after.is_ascii_alphanumeric() {
                    count += 1;
                }
                i = j + 5;
                continue;
            }
        }
        i += 1;
    }
    count
}

fn extract_pdf_text_tokens(bytes: &[u8]) -> String {
    let mut segments: Vec<String> = Vec::new();
    let mut pos = 0;
    let mut in_text_object = false;

    while pos < bytes.len() {
        if bytes[pos..].starts_with(b"BT") && is_token_boundary(bytes, pos, 2) {
            in_text_object = true;
            pos += 2;
            continue;
        }
        if bytes[pos..].starts_with(b"ET") && is_token_boundary(bytes, pos, 2) {
            in_text_object = false;
            pos += 2;
            continue;
        }

        if in_text_object && bytes[pos] == b'(' {
            let (decoded, next_pos) = read_pdf_literal_string(bytes, pos);
            let mut k = next_pos;
            while k < bytes.len() && bytes[k].is_ascii_whitespace() {
                k += 1;
            }
            if bytes[k..].starts_with(b"Tj") && is_token_boundary(bytes, k, 2) {
                if !decoded.trim().is_empty() {
                    segments.push(decoded);
                }
                pos = k + 2;
                continue;
            }
            pos = next_pos;
            continue;
        }

        if in_text_object && bytes[pos] == b'[' {
            if let Some((array_tokens, next_pos)) = read_pdf_tj_array(bytes, pos) {
                let mut k = next_pos;
                while k < bytes.len() && bytes[k].is_ascii_whitespace() {
                    k += 1;
                }
                if bytes[k..].starts_with(b"TJ") && is_token_boundary(bytes, k, 2) {
                    if !array_tokens.trim().is_empty() {
                        segments.push(array_tokens);
                    }
                    pos = k + 2;
                    continue;
                }
                pos = next_pos;
                continue;
            }
        }

        pos += 1;
    }

    segments
        .join(" ")
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

fn is_token_boundary(bytes: &[u8], start: usize, len: usize) -> bool {
    let before_ok = start == 0
        || bytes[start - 1].is_ascii_whitespace()
        || matches!(bytes[start - 1], b')' | b']' | b'>' | b'/');
    let end = start + len;
    let after_ok = end >= bytes.len()
        || bytes[end].is_ascii_whitespace()
        || matches!(bytes[end], b'(' | b'[' | b'<' | b'/');
    before_ok && after_ok
}

fn read_pdf_literal_string(bytes: &[u8], open_paren: usize) -> (String, usize) {
    let mut out = String::new();
    let mut i = open_paren + 1;
    let mut depth = 1_usize;

    while i < bytes.len() && depth > 0 {
        match bytes[i] {
            b'\\' => {
                i += 1;
                if i >= bytes.len() {
                    break;
                }
                match bytes[i] {
                    b'n' => out.push('\n'),
                    b'r' => out.push('\r'),
                    b't' => out.push('\t'),
                    b'b' => out.push('\x08'),
                    b'f' => out.push('\x0c'),
                    b'(' => out.push('('),
                    b')' => out.push(')'),
                    b'\\' => out.push('\\'),
                    b'\r' | b'\n' => {
                        if bytes[i] == b'\r' && bytes.get(i + 1) == Some(&b'\n') {
                            i += 1;
                        }
                    }
                    b'0'..=b'7' => {
                        let mut oct = (bytes[i] - b'0') as u32;
                        for _ in 0..2 {
                            if let Some(&next) = bytes.get(i + 1)
                                && (b'0'..=b'7').contains(&next)
                            {
                                oct = oct * 8 + (next - b'0') as u32;
                                i += 1;
                            } else {
                                break;
                            }
                        }
                        if (0x20..=0x7E).contains(&oct) {
                            out.push(oct as u8 as char);
                        }
                    }
                    other => {
                        if (0x20..=0x7E).contains(&other) {
                            out.push(other as char);
                        }
                    }
                }
            }
            b'(' => {
                depth += 1;
                out.push('(');
            }
            b')' => {
                depth -= 1;
                if depth > 0 {
                    out.push(')');
                }
            }
            b if b == b'\n' || b == b'\r' || b == b'\t' => out.push(' '),
            b if (0x20..=0x7E).contains(&b) => out.push(b as char),
            _ => {}
        }
        i += 1;
    }

    (out, i)
}

fn read_pdf_tj_array(bytes: &[u8], open_bracket: usize) -> Option<(String, usize)> {
    let mut out = String::new();
    let mut i = open_bracket + 1;
    let limit = bytes.len().min(open_bracket + 64 * 1024);

    while i < limit {
        match bytes[i] {
            b']' => return Some((out, i + 1)),
            b'(' => {
                let (decoded, next_pos) = read_pdf_literal_string(bytes, i);
                out.push_str(&decoded);
                i = next_pos;
                continue;
            }
            b'-' | b'0'..=b'9' => {
                let start = i;
                if bytes[i] == b'-' {
                    i += 1;
                }
                while i < limit && (bytes[i].is_ascii_digit() || bytes[i] == b'.') {
                    i += 1;
                }
                if let Ok(num_str) = std::str::from_utf8(&bytes[start..i])
                    && let Ok(kern) = num_str.parse::<f64>()
                    && kern < -120.0
                {
                    out.push(' ');
                }
                continue;
            }
            _ => i += 1,
        }
    }

    None
}

fn extract_docx(bytes: &[u8], mime_type: String, byte_size: u64) -> ExtractedFile {
    let is_zip = bytes.starts_with(b"PK\x03\x04");
    if is_zip {
        if let Some(unzipped_text) = extract_docx_via_unzip(bytes) {
            let page_count = (unzipped_text.len() / 1600).max(1);
            return ExtractedFile {
                text: unzipped_text,
                page_count,
                mime_type,
                needs_ocr: false,
                ocr_warning: None,
                byte_size,
            };
        }

        let wt_text = extract_uncompressed_wt_runs(bytes);
        if wt_text.chars().filter(|c| !c.is_whitespace()).count() >= 20 {
            let page_count = (wt_text.len() / 1600).max(1);
            return ExtractedFile {
                text: wt_text,
                page_count,
                mime_type,
                needs_ocr: false,
                ocr_warning: None,
                byte_size,
            };
        }

        let runs = extract_ascii_runs(bytes, 6);
        let page_count = (runs.len() / 1600).max(1);
        return ExtractedFile {
            text: runs,
            page_count,
            mime_type,
            needs_ocr: false,
            ocr_warning: Some(DOCX_ARCHIVE_WARNING.to_string()),
            byte_size,
        };
    }

    let text = String::from_utf8_lossy(bytes).trim().to_string();
    let page_count = (text.len() / 1600).max(1);
    ExtractedFile {
        text,
        page_count,
        mime_type,
        needs_ocr: false,
        ocr_warning: None,
        byte_size,
    }
}

fn extract_docx_via_unzip(bytes: &[u8]) -> Option<String> {
    let tmp = TempFile::write("docx", "docx", bytes)?;
    let output = Command::new("unzip")
        .arg("-p")
        .arg(&tmp.0)
        .arg("word/document.xml")
        .output()
        .ok()?;
    if !output.status.success() || output.stdout.is_empty() {
        return None;
    }
    let xml = String::from_utf8_lossy(&output.stdout);
    let text = strip_docx_xml(&xml);
    (readable_char_count(&text) >= 10).then_some(text)
}

fn strip_docx_xml(xml: &str) -> String {
    let with_breaks = xml
        .replace("</w:p>", "\n\n")
        .replace("</w:tr>", "\n\n")
        .replace("<w:br/>", "\n")
        .replace("<w:br />", "\n")
        .replace("<w:tab/>", "\t")
        .replace("<w:tab />", "\t");

    let mut out = String::with_capacity(with_breaks.len());
    let mut in_tag = false;

    for ch in with_breaks.chars() {
        if ch == '<' {
            in_tag = true;
            continue;
        }
        if ch == '>' && in_tag {
            in_tag = false;
            continue;
        }
        if !in_tag {
            out.push(ch);
        }
    }

    let decoded = decode_html_entities(&out);
    let mut paragraphs = Vec::new();
    for para in decoded.split("\n\n") {
        let lines: Vec<String> = para
            .lines()
            .map(|line| line.split_whitespace().collect::<Vec<_>>().join(" "))
            .filter(|line| !line.is_empty())
            .collect();
        if !lines.is_empty() {
            paragraphs.push(lines.join("\n"));
        }
    }
    paragraphs.join("\n\n")
}

fn extract_uncompressed_wt_runs(bytes: &[u8]) -> String {
    let raw = String::from_utf8_lossy(bytes);
    let mut parts = Vec::new();
    let mut rest = raw.as_ref();

    while let Some(open) = rest.find("<w:t") {
        let after_open = &rest[open..];
        let Some(gt) = after_open.find('>') else {
            break;
        };
        let content_start = &after_open[gt + 1..];
        let Some(close) = content_start.find("</w:t>") else {
            break;
        };
        let snippet = decode_html_entities(content_start[..close].trim());
        if !snippet.is_empty() {
            parts.push(snippet);
        }
        rest = &content_start[close + 6..];
    }

    parts.join(" ")
}

fn extract_ascii_runs(bytes: &[u8], min_len: usize) -> String {
    let mut runs = Vec::new();
    let mut current = String::new();

    for &b in bytes {
        if (0x20..=0x7E).contains(&b) {
            current.push(b as char);
        } else {
            if current.len() >= min_len {
                let trimmed = current.trim();
                if !trimmed.starts_with("PK")
                    && !trimmed.contains(".xml")
                    && !trimmed.contains("_rels/")
                    && !trimmed.contains("word/")
                {
                    runs.push(trimmed.to_string());
                }
            }
            current.clear();
        }
    }

    if current.len() >= min_len {
        let trimmed = current.trim();
        if !trimmed.starts_with("PK")
            && !trimmed.contains(".xml")
            && !trimmed.contains("_rels/")
            && !trimmed.contains("word/")
        {
            runs.push(trimmed.to_string());
        }
    }

    runs.truncate(60);
    runs.join(" ")
}

fn strip_html(html: &str) -> String {
    let without_scripts = remove_tag_block(html, "script");
    let without_styles = remove_tag_block(&without_scripts, "style");

    let mut out = String::with_capacity(without_styles.len());
    let mut in_tag = false;
    let mut tag_buf = String::new();

    for ch in without_styles.chars() {
        if ch == '<' {
            in_tag = true;
            tag_buf.clear();
            continue;
        }
        if ch == '>' && in_tag {
            in_tag = false;
            let tag = tag_buf
                .trim()
                .trim_start_matches('/')
                .split_whitespace()
                .next()
                .unwrap_or("")
                .to_ascii_lowercase();
            if matches!(
                tag.as_str(),
                "br" | "p" | "div" | "li" | "tr" | "h1" | "h2" | "h3" | "h4" | "h5" | "h6"
            ) {
                out.push('\n');
            }
            continue;
        }
        if in_tag {
            tag_buf.push(ch);
        } else {
            out.push(ch);
        }
    }

    let decoded = decode_html_entities(&out);
    let mut lines = Vec::new();
    for line in decoded.lines() {
        let normalized = line.split_whitespace().collect::<Vec<_>>().join(" ");
        if !normalized.is_empty() {
            lines.push(normalized);
        }
    }
    lines.join("\n")
}

fn remove_tag_block(input: &str, tag: &str) -> String {
    let lower = input.to_ascii_lowercase();
    let open_pat = format!("<{tag}");
    let close_pat = format!("</{tag}>");
    let mut result = String::with_capacity(input.len());
    let mut cursor = 0;

    while cursor < input.len() {
        if let Some(rel_open) = lower[cursor..].find(&open_pat) {
            let abs_open = cursor + rel_open;
            result.push_str(&input[cursor..abs_open]);
            if let Some(rel_close) = lower[abs_open..].find(&close_pat) {
                cursor = abs_open + rel_close + close_pat.len();
            } else {
                break;
            }
        } else {
            result.push_str(&input[cursor..]);
            break;
        }
    }

    result
}

fn decode_html_entities(s: &str) -> String {
    s.replace("&nbsp;", " ")
        .replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&apos;", "'")
        .replace("&#39;", "'")
}
