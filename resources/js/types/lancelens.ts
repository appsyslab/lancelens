export type ParseLevel = 'level1_deterministic' | 'level2_landmark';
export type StorageMode = 'inline' | 'uri_ref';
export type SourceStatus = 'indexed' | 'review_needed' | 'failed';
export type ExtractionOrigin = 'deterministic' | 'landmark1' | 'human_verified';
export type ReviewStatus = 'auto_approved' | 'needs_review' | 'approved' | 'overridden';

export interface SourceDocument {
    doc_id: string;
    collection: string;
    filename: string;
    source_type: string;
    external_uri: string;
    content_hash: string;
    mime_type: string;
    file_size_bytes: number;
    page_count: number;
    storage_mode: StorageMode;
    parse_level: ParseLevel;
    status: SourceStatus;
    full_text: string;
    updated_at: string;
    error_message: string | null;
}

export interface ExtractedField {
    extraction_id: string;
    doc_id: string;
    filename: string;
    field_key: string;
    field_label: string;
    value_raw: string;
    value_normalized: string;
    numeric_value: number | null;
    data_type: string;
    page_number: number;
    char_start: number;
    char_end: number;
    confidence: number;
    origin: ExtractionOrigin;
    review_status: ReviewStatus;
    reviewed_by: string | null;
    reviewed_at: string | null;
    conflict_note: string | null;
    review_note?: string | null;
}

export interface GridRow {
    doc_id: string;
    filename: string;
    source_type: string;
    storage_mode: StorageMode;
    parse_level: ParseLevel;
    status: SourceStatus;
    file_size_bytes: number;
    page_count: number;
    updated_at: string;
    vendor: ExtractedField | null;
    annual_value: ExtractedField | null;
    renewal_date: ExtractedField | null;
    auto_renew: ExtractedField | null;
    liability_cap: ExtractedField | null;
    payment_terms: ExtractedField | null;
    avg_confidence: number;
    needs_review_count: number;
    has_conflict: boolean;
}

export interface GridSummary {
    total_documents: number;
    total_annual_value: number;
    avg_annual_value: number;
    auto_renew_count: number;
    review_queue_count: number;
    conflict_count: number;
    verified_percent: number;
    inline_count: number;
    uri_ref_count: number;
}

export interface WorkspaceSettings {
    landbase_configured: boolean;
    extraction_mode: string;
    embedding_provider: string;
    synthesis_provider: string;
    confidence_threshold: number;
    inline_max_mb: number;
    privacy_mode: string;
    gdrive_connected: boolean;
    gdrive_folder: string;
}

export interface SharedProps {
    [key: string]: unknown;
    name?: string;
    status?: string | null;
    reviewCount?: number;
    privacyMode?: string;
    landbaseConfigured?: boolean;
    tableVersion?: number;
}

export function formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatCurrency(value: number): string {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: 0,
    }).format(value);
}
