import { router } from '@inertiajs/react';
import { AlertTriangle, Check, FileText, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ExtractedField, SourceDocument } from '../types/lancelens';
import { formatBytes } from '../types/lancelens';
import { OriginBadge } from './OriginBadge';

interface SpanInspectorProps {
    field: ExtractedField | null;
    source: SourceDocument | null;
    onClose: () => void;
}

export function SpanInspector({ field, source, onClose }: SpanInspectorProps) {
    const [overrideVal, setOverrideVal] = useState('');
    const [editing, setEditing] = useState(false);

    useEffect(() => {
        if (field) {
            setOverrideVal(field.value_normalized);
            setEditing(false);
        }
    }, [field]);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        if (field) {
            window.addEventListener('keydown', onKey);
            return () => window.removeEventListener('keydown', onKey);
        }
    }, [field, onClose]);

    if (!field || !source) return null;

    const text = source.full_text;
    const safeStart = Math.max(0, Math.min(field.char_start, text.length));
    const safeEnd = Math.max(safeStart, Math.min(field.char_end, text.length));
    const before = text.slice(0, safeStart);
    const match = text.slice(safeStart, safeEnd);
    const after = text.slice(safeEnd);

    const submit = (action: 'approve' | 'override') => {
        router.post(
            '/review',
            {
                extraction_id: field.extraction_id,
                action,
                value_normalized: action === 'override' ? overrideVal : undefined,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setEditing(false);
                    onClose();
                },
            },
        );
    };

    return (
        <div className="fixed inset-0 z-50 flex justify-end">
            <div
                className="fixed inset-0 bg-ink/20 backdrop-blur-[1px] transition-opacity duration-150"
                onClick={onClose}
            />
            <aside className="relative z-10 flex h-full w-full max-w-[420px] flex-col border-l border-hairline bg-paper-white shadow-lg">
                <header className="flex items-start justify-between gap-3 border-b border-hairline bg-paper-white px-5 py-4">
                    <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-xs text-ink-muted">
                            <FileText className="h-3.5 w-3.5 shrink-0 text-ink-subtle" />
                            <span className="truncate font-mono text-[11px] font-medium text-ink">
                                {source.filename}
                            </span>
                            <span className="text-ink-subtle">·</span>
                            <span className="font-mono text-[11px] tabular-nums text-ink-subtle">
                                p.{field.page_number}
                            </span>
                        </div>
                        <h2 className="mt-1 font-display text-base font-semibold tracking-tight text-ink">
                            {field.field_label}
                        </h2>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded p-1.5 text-ink-subtle transition-colors duration-100 hover:bg-stone hover:text-ink"
                        aria-label="Close inspector"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </header>

                <div className="flex-1 overflow-y-auto px-5 py-5">
                    <div className="rounded-md border border-hairline bg-stone p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-medium text-ink-muted">
                                Extracted value
                            </span>
                            <OriginBadge
                                origin={field.origin}
                                confidence={field.confidence}
                                reviewStatus={field.review_status}
                            />
                        </div>

                        {editing ? (
                            <div className="mt-3 flex gap-2">
                                <input
                                    type="text"
                                    value={overrideVal}
                                    onChange={(e) => setOverrideVal(e.target.value)}
                                    className="flex-1 rounded border border-hairline bg-paper-white px-3 py-1.5 text-sm text-ink outline-none focus:border-navy focus:ring-1 focus:ring-navy"
                                />
                                <button
                                    type="button"
                                    onClick={() => submit('override')}
                                    className="rounded bg-navy px-3 py-1.5 text-xs font-semibold text-paper-white transition-colors duration-100 hover:bg-navy-hover"
                                >
                                    Save
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setEditing(false)}
                                    className="rounded border border-hairline bg-paper-white px-3 py-1.5 text-xs font-medium text-ink-muted transition-colors duration-100 hover:bg-stone-container hover:text-ink"
                                >
                                    Cancel
                                </button>
                            </div>
                        ) : (
                            <div className="mt-2 font-display text-2xl font-semibold tracking-tight text-ink tabular-nums">
                                {field.value_normalized}
                            </div>
                        )}

                        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-hairline pt-2.5 font-mono text-[11px] text-ink-subtle tabular-nums">
                            <span className="rounded-sm bg-paper-white px-1.5 py-0.5 text-ink-muted ring-1 ring-hairline">
                                [char {field.char_start}–{field.char_end}]
                            </span>
                            <span>type: {field.data_type}</span>
                            <span>
                                {source.storage_mode} ({formatBytes(source.file_size_bytes)})
                            </span>
                        </div>
                    </div>

                    {field.conflict_note && (
                        <div className="mt-4 flex items-start gap-2.5 rounded-md border border-review/30 bg-review-tint p-3.5 text-xs text-review">
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-review" />
                            <div>
                                <div className="font-semibold">Needs review</div>
                                <p className="mt-0.5 leading-relaxed text-review/90">
                                    {field.conflict_note}
                                </p>
                            </div>
                        </div>
                    )}

                    <div className="mt-6">
                        <div className="mb-2 flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-ink">
                                Exact source grounding
                            </span>
                            <span className="truncate font-mono text-[11px] text-ink-subtle">
                                {source.external_uri}
                            </span>
                        </div>
                        <div className="rounded-md border border-hairline bg-paper p-4 text-[13px] leading-6 whitespace-pre-wrap text-ink-muted">
                            {before}
                            <mark className="rounded-sm bg-review-tint px-1 py-0.5 font-medium text-review ring-1 ring-review/40">
                                {match || field.value_raw}
                            </mark>
                            {after}
                        </div>
                    </div>
                </div>

                <footer className="flex items-center justify-between border-t border-hairline bg-stone px-5 py-3.5">
                    <span className="text-xs text-ink-subtle">
                        {field.reviewed_by
                            ? `Verified by ${field.reviewed_by}`
                            : 'Press Esc to close'}
                    </span>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setEditing(true)}
                            className="rounded border border-hairline bg-paper-white px-3 py-1.5 text-xs font-semibold text-ink transition-colors duration-100 hover:bg-stone-container"
                        >
                            Override
                        </button>
                        <button
                            type="button"
                            onClick={() => submit('approve')}
                            className="inline-flex items-center gap-1.5 rounded bg-navy px-3 py-1.5 text-xs font-semibold text-paper-white transition-colors duration-100 hover:bg-navy-hover"
                        >
                            <Check className="h-3.5 w-3.5" />
                            Approve
                        </button>
                    </div>
                </footer>
            </aside>
        </div>
    );
}
