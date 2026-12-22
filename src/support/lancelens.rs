use serde::{Deserialize, Serialize};

pub const INLINE_MAX_BYTES: u64 = 5 * 1024 * 1024;
pub const DEFAULT_CONFIDENCE_THRESHOLD: f32 = 0.85;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ParseLevel {
    Level1Deterministic,
    Level2Landmark,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum StorageMode {
    Inline,
    UriRef,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum SourceStatus {
    Indexed,
    ReviewNeeded,
    Failed,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ExtractionOrigin {
    Deterministic,
    Landmark1,
    HumanVerified,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ReviewStatus {
    AutoApproved,
    NeedsReview,
    Approved,
    Overridden,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SourceDocument {
    pub doc_id: String,
    pub collection: String,
    pub filename: String,
    pub source_type: String,
    pub external_uri: String,
    pub content_hash: String,
    pub mime_type: String,
    pub file_size_bytes: u64,
    pub page_count: usize,
    pub storage_mode: StorageMode,
    pub parse_level: ParseLevel,
    pub status: SourceStatus,
    pub full_text: String,
    pub updated_at: String,
    pub error_message: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExtractedField {
    pub extraction_id: String,
    pub doc_id: String,
    pub filename: String,
    pub field_key: String,
    pub field_label: String,
    pub value_raw: String,
    pub value_normalized: String,
    pub numeric_value: Option<f64>,
    pub data_type: String,
    pub page_number: usize,
    pub char_start: usize,
    pub char_end: usize,
    pub confidence: f32,
    pub origin: ExtractionOrigin,
    pub review_status: ReviewStatus,
    pub reviewed_by: Option<String>,
    pub reviewed_at: Option<String>,
    pub conflict_note: Option<String>,
    /// Why a person should check this value. Only relevant while it needs review.
    #[serde(default)]
    pub review_note: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DocumentChunk {
    pub chunk_id: String,
    pub doc_id: String,
    pub filename: String,
    pub page_number: usize,
    pub char_start: usize,
    pub char_end: usize,
    pub text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WorkspaceSettings {
    pub landbase_configured: bool,
    pub extraction_mode: String,
    pub embedding_provider: String,
    pub synthesis_provider: String,
    pub confidence_threshold: f32,
    pub inline_max_mb: u64,
    pub privacy_mode: String,
    pub gdrive_connected: bool,
    pub gdrive_folder: String,
}

impl WorkspaceSettings {
    pub fn uses_landmark(&self) -> bool {
        self.extraction_mode == "level2_landmark"
    }

    pub fn is_local_only(&self) -> bool {
        !self.uses_landmark()
            && self.embedding_provider.starts_with("local")
            && self.synthesis_provider.starts_with("local")
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GridRow {
    pub doc_id: String,
    pub filename: String,
    pub source_type: String,
    pub storage_mode: StorageMode,
    pub parse_level: ParseLevel,
    pub status: SourceStatus,
    pub file_size_bytes: u64,
    pub page_count: usize,
    pub updated_at: String,
    pub vendor: Option<ExtractedField>,
    pub annual_value: Option<ExtractedField>,
    pub renewal_date: Option<ExtractedField>,
    pub auto_renew: Option<ExtractedField>,
    pub liability_cap: Option<ExtractedField>,
    pub payment_terms: Option<ExtractedField>,
    pub avg_confidence: f32,
    pub needs_review_count: usize,
    pub has_conflict: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GridSummary {
    pub total_documents: usize,
    pub total_annual_value: f64,
    pub avg_annual_value: f64,
    pub auto_renew_count: usize,
    pub review_queue_count: usize,
    pub conflict_count: usize,
    pub verified_percent: f32,
    pub inline_count: usize,
    pub uri_ref_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SearchHit {
    pub chunk_id: String,
    pub doc_id: String,
    pub filename: String,
    pub page_number: usize,
    pub char_start: usize,
    pub char_end: usize,
    pub snippet: String,
    pub score: f32,
    pub match_type: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LanceLensDatabase {
    pub sources: Vec<SourceDocument>,
    pub extractions: Vec<ExtractedField>,
    pub chunks: Vec<DocumentChunk>,
    pub settings: WorkspaceSettings,
    pub table_version: u64,
    /// Older workspaces stored some positions as bytes. They are converted once, on load.
    #[serde(default)]
    pub positions_in_characters: bool,
}
