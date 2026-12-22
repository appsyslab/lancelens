use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;

use serde::{Deserialize, Serialize};
use serde_json::{Value, json};

use crate::config::services::EmbeddingKeys;
use crate::services::outbound::{self, Service};
use crate::support::lancelens::{LanceLensDatabase, WorkspaceSettings};

pub const EMBEDDING_DIM: usize = 64;
const CACHE_PATH: &str = "storage/lancelens/embeddings.json";
const OLLAMA_PATH: &str = "/api/embeddings";
const OLLAMA_MODEL: &str = "nomic-embed-text";
const OPENAI_URL: &str = "https://api.openai.com/v1/embeddings";
const OPENAI_MODEL: &str = "text-embedding-3-small";
const VOYAGE_URL: &str = "https://api.voyageai.com/v1/embeddings";
const VOYAGE_MODEL: &str = "voyage-3-large";
const FALLBACK_PROVIDER: &str = "lexical_hash_fallback";
const FALLBACK_MODEL: &str = "trigram-hash-64d";

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EmbeddingResult {
    pub vector: Vec<f32>,
    pub provider: String,
    pub model: String,
    pub is_dense_live: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BackfillReport {
    pub chunks_total: usize,
    pub chunks_embedded: usize,
    pub provider: String,
    pub model: String,
    pub used_live_dense: bool,
    pub error: Option<String>,
}

pub async fn embed_text(text: &str, settings: &WorkspaceSettings) -> EmbeddingResult {
    let normalized = settings.embedding_provider.trim().to_ascii_lowercase();
    let live = match normalized.as_str() {
        "local_ollama" => embed_ollama(text).await.map(|v| (OLLAMA_MODEL, v)),
        "openai" => embed_openai(text, settings).await.map(|v| (OPENAI_MODEL, v)),
        "voyage" => embed_voyage(text, settings).await.map(|v| (VOYAGE_MODEL, v)),
        _ => None,
    };

    if let Some((model, vector)) = live {
        return EmbeddingResult {
            vector,
            provider: normalized,
            model: model.to_string(),
            is_dense_live: true,
        };
    }

    EmbeddingResult {
        vector: embed_deterministic(text),
        provider: FALLBACK_PROVIDER.to_string(),
        model: FALLBACK_MODEL.to_string(),
        is_dense_live: false,
    }
}

pub fn embed_deterministic(text: &str) -> Vec<f32> {
    let cleaned: Vec<char> = text
        .to_lowercase()
        .chars()
        .filter(|c| c.is_alphanumeric() || c.is_whitespace())
        .collect();

    let mut vector = vec![0.0_f32; EMBEDDING_DIM];
    if cleaned.is_empty() {
        return vector;
    }

    if cleaned.len() < 3 {
        let token: String = cleaned.into_iter().collect();
        if !token.trim().is_empty() {
            accumulate_hash(&mut vector, token.as_bytes());
        }
    } else {
        let mut buf = String::with_capacity(12);
        for window in cleaned.windows(3) {
            buf.clear();
            for &ch in window {
                buf.push(ch);
            }
            if !buf.trim().is_empty() {
                accumulate_hash(&mut vector, buf.as_bytes());
            }
        }
    }

    l2_normalize(&mut vector);
    vector
}

pub fn cosine_similarity(a: &[f32], b: &[f32]) -> f32 {
    if a.is_empty() || b.is_empty() || a.len() != b.len() {
        return 0.0;
    }

    let mut dot = 0.0_f32;
    let mut norm_a = 0.0_f32;
    let mut norm_b = 0.0_f32;
    for (&x, &y) in a.iter().zip(b.iter()) {
        dot += x * y;
        norm_a += x * x;
        norm_b += y * y;
    }

    let denom = norm_a.sqrt() * norm_b.sqrt();
    if denom == 0.0 {
        return 0.0;
    }

    (dot / denom).clamp(0.0, 1.0)
}

pub fn cache_count() -> usize {
    load_cache().len()
}

pub async fn backfill_chunks(db: &LanceLensDatabase) -> BackfillReport {
    let mut cache = load_cache();
    let chunks_total = db.chunks.len();
    let mut chunks_embedded = 0_usize;
    let mut used_live_dense = false;
    let mut reported_provider = FALLBACK_PROVIDER.to_string();
    let mut reported_model = FALLBACK_MODEL.to_string();

    for chunk in &db.chunks {
        let result = embed_text(&chunk.text, &db.settings).await;
        if result.is_dense_live && !used_live_dense {
            used_live_dense = true;
            reported_provider = result.provider;
            reported_model = result.model;
        }
        cache.insert(chunk.chunk_id.clone(), result.vector);
        chunks_embedded += 1;
    }

    let error = save_cache(&cache)
        .err()
        .map(|err| format!("Failed to save embedding cache: {err}"));

    BackfillReport {
        chunks_total,
        chunks_embedded,
        provider: reported_provider,
        model: reported_model,
        used_live_dense,
        error,
    }
}

pub fn load_cache() -> HashMap<String, Vec<f32>> {
    let path = PathBuf::from(CACHE_PATH);
    fs::read_to_string(path)
        .ok()
        .and_then(|raw| serde_json::from_str::<HashMap<String, Vec<f32>>>(&raw).ok())
        .unwrap_or_default()
}

pub fn save_cache(cache: &HashMap<String, Vec<f32>>) -> std::io::Result<()> {
    let path = PathBuf::from(CACHE_PATH);
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    let json = serde_json::to_string_pretty(cache).expect("serialize embedding cache");
    fs::write(path, json)
}

async fn embed_ollama(text: &str) -> Option<Vec<f32>> {
    let payload = json!({
        "model": OLLAMA_MODEL,
        "prompt": text,
    });
    let response = outbound::post_to_ollama(OLLAMA_PATH)
        .accept_json()
        .json(payload)
        .await
        .ok()?;
    if !response.successful() {
        return None;
    }
    let body: Value = response.json().ok()?;
    parse_float_vec(body.get("embedding")?)
}

async fn embed_openai(text: &str, settings: &WorkspaceSettings) -> Option<Vec<f32>> {
    let api_key = present(&laravel::config().section::<EmbeddingKeys>().openai)?;
    let payload = json!({
        "model": OPENAI_MODEL,
        "input": text,
    });
    let response = outbound::post(settings, Service::OpenAi, OPENAI_URL)
        .ok()?
        .token(&api_key)
        .accept_json()
        .json(payload)
        .await
        .ok()?;
    if !response.successful() {
        return None;
    }
    let body: Value = response.json().ok()?;
    parse_float_vec(body.get("data")?.get(0)?.get("embedding")?)
}

async fn embed_voyage(text: &str, settings: &WorkspaceSettings) -> Option<Vec<f32>> {
    let api_key = present(&laravel::config().section::<EmbeddingKeys>().voyage)?;
    let payload = json!({
        "model": VOYAGE_MODEL,
        "input": [text],
    });
    let response = outbound::post(settings, Service::Voyage, VOYAGE_URL)
        .ok()?
        .token(&api_key)
        .accept_json()
        .json(payload)
        .await
        .ok()?;
    if !response.successful() {
        return None;
    }
    let body: Value = response.json().ok()?;
    parse_float_vec(body.get("data")?.get(0)?.get("embedding")?)
}

fn present(key: &Option<String>) -> Option<String> {
    key.as_deref().map(|s| s.trim().to_string()).filter(|s| !s.is_empty())
}

fn parse_float_vec(value: &Value) -> Option<Vec<f32>> {
    let arr = value.as_array()?;
    if arr.is_empty() {
        return None;
    }
    let mut vec = Vec::with_capacity(arr.len());
    for item in arr {
        vec.push(item.as_f64()? as f32);
    }
    Some(vec)
}

fn accumulate_hash(vector: &mut [f32], bytes: &[u8]) {
    let hash = fnv1a_64(bytes);
    let bucket = (hash as usize) % vector.len();
    let sign = if (hash >> 32) & 1 == 0 { 1.0_f32 } else { -1.0_f32 };
    vector[bucket] += sign;
}

// FNV-1a keeps deterministic hashing stable across runs and platforms.
fn fnv1a_64(bytes: &[u8]) -> u64 {
    let mut hash = 0xcbf2_9ce4_8422_2325_u64;
    for &b in bytes {
        hash ^= b as u64;
        hash = hash.wrapping_mul(0x0100_0000_01b3);
    }
    hash
}

fn l2_normalize(vector: &mut [f32]) {
    let norm = vector.iter().map(|v| v * v).sum::<f32>().sqrt();
    if norm > 0.0 {
        for v in vector.iter_mut() {
            *v /= norm;
        }
    }
}
