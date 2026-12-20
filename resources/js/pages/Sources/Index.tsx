import { Head, router } from '@inertiajs/react';
import {
    AlertTriangle,
    Code2,
    FileText,
    HardDrive,
    Sparkles,
    Trash2,
    Upload,
    X,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { GDriveSyncCard } from '../../components/GDriveSyncCard';
import { VectorIndexCard } from '../../components/VectorIndexCard';
import { StudioLayout } from '../../layouts/StudioLayout';
import type { SourceDocument, WorkspaceSettings } from '../../types/lancelens';
import { formatBytes } from '../../types/lancelens';

const INLINE_MAX_BYTES = 5 * 1024 * 1024;
const ACCEPTED_TYPES = '.pdf,.docx,.md,.txt,.csv,.json,.html,.htm';

interface Props {
    sources: SourceDocument[];
    chunkCount: number;
    settings: WorkspaceSettings;
    estimatedLandmarkCost: number;
}

interface PendingFile {
    filename: string;
    mimeType: string;
    size: number;
    contentBase64: string;
}

function isOcrWarning(message: string | null | undefined): boolean {
    return Boolean(message && message.toLowerCase().includes('ocr'));
}

export default function SourcesIndex({
    sources,
    chunkCount,
    settings,
    estimatedLandmarkCost,
}: Props) {
    const [tab, setTab] = useState<'upload' | 'paste'>('upload');
    const [filename, setFilename] = useState('');
    const [content, setContent] = useState('');
    const [pendingFile, setPendingFile] = useState<PendingFile | null>(null);
    const [dragActive, setDragActive] = useState(false);
    const [readError, setReadError] = useState<string | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const ocrCount = sources.filter((s) => isOcrWarning(s.error_message)).length;

    const handleFileSelected = (file: File | undefined) => {
        if (!file) return;
        setReadError(null);

        const reader = new FileReader();
        reader.onload = () => {
            const result = typeof reader.result === 'string' ? reader.result : '';
            const base64Idx = result.indexOf(';base64,');
            const contentBase64 = base64Idx >= 0 ? result.slice(base64Idx + 8) : result;
            setPendingFile({
                filename: file.name,
                mimeType: file.type || 'application/octet-stream',
                size: file.size,
                contentBase64,
            });
        };
        reader.onerror = () => {
            setReadError('Could not read the selected file. Please try again.');
        };
        reader.readAsDataURL(file);
    };

    const onDrop = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.stopPropagation();
        setDragActive(false);
        const file = e.dataTransfer.files?.[0];
        handleFileSelected(file);
    };

    const uploadFile = () => {
        if (!pendingFile) return;
        setSubmitting(true);
        router.post(
            '/sources/upload',
            {
                filename: pendingFile.filename,
                content_base64: pendingFile.contentBase64,
                mime_type: pendingFile.mimeType,
            },
            {
                onFinish: () => {
                    setSubmitting(false);
                    setPendingFile(null);
                    if (fileInputRef.current) {
                        fileInputRef.current.value = '';
                    }
                },
            },
        );
    };

    const ingestPaste = (e: React.FormEvent) => {
        e.preventDefault();
        if (!content.trim()) return;
        setSubmitting(true);
        router.post(
            '/sources',
            {
                filename: filename.trim() || 'new_contract.txt',
                content,
                source_type: 'upload',
            },
            {
                onFinish: () => {
                    setSubmitting(false);
                    setFilename('');
                    setContent('');
                },
            },
        );
    };

    return (
        <StudioLayout
            title="Sources & Sync"
            subtitle="SHA-256 deduplicated · Inline < 5 MB, URI-ref ≥ 5 MB · Level 1 deterministic parser"
        >
            <Head title="Sources — LanceLens" />

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="overflow-hidden rounded-md border border-hairline bg-paper-white lg:col-span-7">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline bg-stone px-5 py-2.5">
                        <div className="flex items-center gap-1 rounded-md border border-hairline bg-paper p-0.5">
                            <button
                                type="button"
                                onClick={() => setTab('upload')}
                                className={`rounded px-2.5 py-1 text-xs font-semibold transition ${
                                    tab === 'upload'
                                        ? 'bg-paper-white text-ink shadow-xs'
                                        : 'text-ink-muted hover:text-ink'
                                }`}
                            >
                                Upload file
                            </button>
                            <button
                                type="button"
                                onClick={() => setTab('paste')}
                                className={`rounded px-2.5 py-1 text-xs font-semibold transition ${
                                    tab === 'paste'
                                        ? 'bg-paper-white text-ink shadow-xs'
                                        : 'text-ink-muted hover:text-ink'
                                }`}
                            >
                                Paste text
                            </button>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-full bg-verified-tint px-2.5 py-0.5 text-[10px] font-semibold text-verified">
                            <Code2 className="h-3 w-3" /> Zero API key
                        </span>
                    </div>

                    {tab === 'upload' ? (
                        <div className="p-5">
                            <div
                                role="button"
                                tabIndex={0}
                                onClick={() => fileInputRef.current?.click()}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault();
                                        fileInputRef.current?.click();
                                    }
                                }}
                                onDragEnter={(e) => {
                                    e.preventDefault();
                                    setDragActive(true);
                                }}
                                onDragOver={(e) => {
                                    e.preventDefault();
                                    if (!dragActive) setDragActive(true);
                                }}
                                onDragLeave={(e) => {
                                    e.preventDefault();
                                    setDragActive(false);
                                }}
                                onDrop={onDrop}
                                className={`flex cursor-pointer flex-col items-center justify-center rounded-md border-2 border-dashed px-6 py-8 text-center transition ${
                                    dragActive
                                        ? 'border-navy bg-stone'
                                        : 'border-hairline bg-paper hover:border-navy hover:bg-stone/60'
                                }`}
                            >
                                <div className="flex h-10 w-10 items-center justify-center rounded-full border border-hairline bg-paper-white text-navy">
                                    <Upload className="h-4 w-4" />
                                </div>
                                <p className="mt-3 text-xs font-semibold text-ink">
                                    Drop a document here or click to browse
                                </p>
                                <p className="mt-1 text-[11px] text-ink-muted">
                                    PDF, DOCX, Markdown, CSV, TXT, HTML, or JSON · Scanned PDFs are
                                    flagged automatically
                                </p>
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept={ACCEPTED_TYPES}
                                    onChange={(e) => handleFileSelected(e.target.files?.[0])}
                                    className="hidden"
                                />
                            </div>

                            {readError && (
                                <div className="mt-3 flex items-center gap-2 rounded-md border border-conflict/30 bg-conflict-tint px-3 py-2 text-xs text-conflict-ink">
                                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                                    {readError}
                                </div>
                            )}

                            {pendingFile && (
                                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-hairline bg-paper px-3.5 py-2.5">
                                    <div className="flex min-w-0 items-center gap-2.5">
                                        <FileText className="h-4 w-4 shrink-0 text-navy" />
                                        <div className="min-w-0">
                                            <div className="truncate text-xs font-semibold text-ink">
                                                {pendingFile.filename}
                                            </div>
                                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[10px] text-ink-muted tabular-nums">
                                                <span className="font-mono">
                                                    {formatBytes(pendingFile.size)}
                                                </span>
                                                <span
                                                    className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono font-semibold ${
                                                        pendingFile.size < INLINE_MAX_BYTES
                                                            ? 'border-verified/20 bg-verified-tint text-verified'
                                                            : 'border-review/25 bg-review-tint text-review'
                                                    }`}
                                                >
                                                    <HardDrive className="h-2.5 w-2.5" />
                                                    {pendingFile.size < INLINE_MAX_BYTES
                                                        ? '< 5 MB inline'
                                                        : '≥ 5 MB uri_ref'}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setPendingFile(null);
                                            if (fileInputRef.current) {
                                                fileInputRef.current.value = '';
                                            }
                                        }}
                                        className="rounded p-1 text-ink-muted transition hover:bg-stone hover:text-ink"
                                        title="Remove selected file"
                                    >
                                        <X className="h-3.5 w-3.5" />
                                    </button>
                                </div>
                            )}

                            <div className="mt-4 flex items-center justify-between gap-3">
                                <span className="text-[11px] text-ink-subtle tabular-nums">
                                    Inline limit: 5.0 MB · SHA-256 deduplicated on upload
                                </span>
                                <button
                                    type="button"
                                    onClick={uploadFile}
                                    disabled={submitting || !pendingFile}
                                    className="inline-flex items-center gap-1.5 rounded-md bg-navy px-4 py-2 text-xs font-semibold text-white transition hover:bg-navy-hover disabled:opacity-50"
                                >
                                    <Upload className="h-3.5 w-3.5" />
                                    {submitting ? 'Uploading...' : 'Upload & Index'}
                                </button>
                            </div>
                        </div>
                    ) : (
                        <form onSubmit={ingestPaste} className="p-5">
                            <p className="text-xs text-ink-muted">
                                Paste text or Markdown to run instant SHA-256 hashing, chunking, and
                                deterministic span extraction in Rust.
                            </p>

                            <div className="mt-4 space-y-3">
                                <input
                                    type="text"
                                    value={filename}
                                    onChange={(e) => setFilename(e.target.value)}
                                    placeholder="Filename (e.g., Atlas_MSA_2027.md)"
                                    className="w-full rounded-md border border-hairline bg-paper px-3 py-2 text-xs text-ink outline-none transition placeholder:text-ink-subtle focus:border-navy focus:bg-paper-white focus:ring-1 focus:ring-navy"
                                />
                                <textarea
                                    rows={5}
                                    value={content}
                                    onChange={(e) => setContent(e.target.value)}
                                    placeholder="Annual fee: $75,000 billed Net 30. Renewal date: 2027-06-30."
                                    className="w-full rounded-md border border-hairline bg-paper px-3 py-2 font-mono text-xs leading-relaxed text-ink outline-none transition placeholder:font-sans placeholder:text-ink-subtle focus:border-navy focus:bg-paper-white focus:ring-1 focus:ring-navy"
                                />
                                <button
                                    type="submit"
                                    disabled={submitting || !content.trim()}
                                    className="inline-flex items-center gap-1.5 rounded-md bg-navy px-4 py-2 text-xs font-semibold text-white transition hover:bg-navy-hover disabled:opacity-50"
                                >
                                    <Upload className="h-3.5 w-3.5" />
                                    {submitting ? 'Parsing...' : 'Parse & Index'}
                                </button>
                            </div>
                        </form>
                    )}
                </div>

                <div className="space-y-4 lg:col-span-5">
                    <GDriveSyncCard
                        connected={settings.gdrive_connected}
                        folder={settings.gdrive_folder}
                    />

                    <VectorIndexCard
                        provider={settings.embedding_provider}
                        chunkCount={chunkCount}
                    />

                    <div className="overflow-hidden rounded-md border border-hairline bg-paper-white">
                        <div className="flex items-center justify-between border-b border-hairline bg-stone px-5 py-3">
                            <div className="flex items-center gap-2 font-display text-sm font-semibold text-ink">
                                <Sparkles className="h-4 w-4 text-review" />
                                Landmark-1 dry-run estimate
                            </div>
                            <span className="rounded-full bg-review-tint px-2 py-0.5 text-[10px] font-semibold text-review">
                                Dry run
                            </span>
                        </div>
                        <div className="p-5">
                            <p className="text-xs text-ink-muted tabular-nums">
                                Projected System One input-only cost across {sources.length} docs (
                                {chunkCount} chunks):
                            </p>
                            <div className="mt-2 font-display text-2xl font-bold text-ink tabular-nums">
                                ${estimatedLandmarkCost.toFixed(6)}
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {ocrCount > 0 && (
                <div className="mt-6 flex items-start gap-2.5 rounded-md border border-review/30 bg-review-tint px-4 py-3 text-xs text-review">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <div>
                        <span className="font-semibold">
                            {ocrCount} {ocrCount === 1 ? 'document requires' : 'documents require'}{' '}
                            OCR
                        </span>{' '}
                        — Image-only or scanned PDFs were detected with low text density. Run OCR
                        before Level 2 Landmark-1 extraction.
                    </div>
                </div>
            )}

            <section className="mt-4 overflow-hidden rounded-md border border-hairline bg-paper-white">
                <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                        <thead>
                            <tr className="border-b border-hairline bg-stone text-[11px] font-semibold tracking-wide text-ink-muted uppercase">
                                <th className="px-4 py-2.5">File</th>
                                <th className="px-4 py-2.5">Source</th>
                                <th className="px-4 py-2.5">Storage policy</th>
                                <th className="px-4 py-2.5">SHA-256</th>
                                <th className="px-4 py-2.5 text-right">Size</th>
                                <th className="px-4 py-2.5 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-hairline">
                            {sources.map((s) => {
                                const needsOcr = isOcrWarning(s.error_message);
                                return (
                                    <tr key={s.doc_id} className="transition hover:bg-paper">
                                        <td className="px-4 py-3">
                                            <div className="flex flex-wrap items-center gap-2 font-medium text-ink">
                                                <span>{s.filename}</span>
                                                {needsOcr && (
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-review-tint px-2 py-0.5 text-[10px] font-semibold text-review">
                                                        <AlertTriangle className="h-2.5 w-2.5" />
                                                        Needs OCR
                                                    </span>
                                                )}
                                            </div>
                                            {s.error_message && (
                                                <div
                                                    className={`mt-1 text-[11px] ${
                                                        needsOcr ? 'text-review' : 'text-ink-muted'
                                                    }`}
                                                >
                                                    {s.error_message}
                                                </div>
                                            )}
                                        </td>
                                        <td className="px-4 py-3 text-ink-muted">
                                            {s.source_type}
                                        </td>
                                        <td className="px-4 py-3">
                                            <span className="inline-flex items-center gap-1 rounded border border-hairline bg-stone px-2 py-0.5 font-mono text-[10px] text-ink-muted">
                                                <HardDrive className="h-3 w-3" />
                                                {s.storage_mode === 'inline'
                                                    ? 'inline (<5MB)'
                                                    : 'uri_ref'}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3 font-mono text-[10px] text-ink-subtle tabular-nums">
                                            {s.content_hash.slice(0, 12)}…
                                        </td>
                                        <td className="px-4 py-3 text-right font-mono text-ink tabular-nums">
                                            {formatBytes(s.file_size_bytes)}
                                        </td>
                                        <td className="px-4 py-3 text-right">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    router.post(
                                                        '/sources/gdrive/tombstone',
                                                        { doc_id: s.doc_id },
                                                        { preserveScroll: true },
                                                    )
                                                }
                                                className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold text-ink-muted transition hover:bg-conflict-tint hover:text-conflict-ink"
                                                title="Atomically remove from sources, extractions, and chunks"
                                            >
                                                <Trash2 className="h-3 w-3" />
                                                Tombstone
                                            </button>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </section>
        </StudioLayout>
    );
}
