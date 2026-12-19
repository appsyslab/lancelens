import { Head, router } from '@inertiajs/react';
import { AlertTriangle, Check, CheckCircle2, FileText, Pencil } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { StudioLayout } from '../../layouts/StudioLayout';
import type { ExtractedField, SourceDocument } from '../../types/lancelens';

interface Props {
    items: ExtractedField[];
    resolved: ExtractedField[];
    sources: SourceDocument[];
}

function getStatusPill(field: ExtractedField): { label: string; className: string } {
    if (field.conflict_note) {
        return {
            label: 'Conflict',
            className: 'border-conflict/30 bg-conflict-tint text-conflict-ink',
        };
    }
    if (field.review_status === 'overridden') {
        return {
            label: 'Overridden',
            className: 'border-override/25 bg-override-tint text-override',
        };
    }
    if (field.review_status === 'needs_review') {
        return {
            label: 'Needs review',
            className: 'border-review/30 bg-review-tint text-review',
        };
    }
    if (field.origin === 'human_verified' || field.review_status === 'approved') {
        return {
            label: 'Verified',
            className: 'border-verified/20 bg-verified-tint text-verified',
        };
    }
    if (field.origin === 'landmark1') {
        return {
            label: 'Landmark-1',
            className: 'border-hairline bg-stone text-ink-muted',
        };
    }
    return {
        label: 'L1',
        className: 'border-verified/20 bg-verified-tint text-verified',
    };
}

export default function ReviewIndex({ items, resolved, sources }: Props) {
    const [activeIdx, setActiveIdx] = useState(0);
    const [overrideVal, setOverrideVal] = useState('');

    const sourceMap = useMemo(() => {
        const map = new Map<string, SourceDocument>();
        for (const s of sources) map.set(s.doc_id, s);
        return map;
    }, [sources]);

    const current = items[Math.min(activeIdx, Math.max(items.length - 1, 0))] ?? null;
    const activeSource = current ? sourceMap.get(current.doc_id) ?? null : null;

    useEffect(() => {
        if (current) setOverrideVal(current.value_normalized);
    }, [current]);

    const decide = (field: ExtractedField, action: 'approve' | 'override') => {
        router.post(
            '/review',
            {
                extraction_id: field.extraction_id,
                action,
                value_normalized: action === 'override' ? overrideVal : undefined,
            },
            { preserveScroll: true },
        );
    };

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
                return;
            }
            if (e.key.toLowerCase() === 'j') {
                setActiveIdx((i) => Math.min(i + 1, items.length - 1));
            }
            if (e.key.toLowerCase() === 'k') {
                setActiveIdx((i) => Math.max(i - 1, 0));
            }
            if (e.key.toLowerCase() === 'a' && current) {
                decide(current, 'approve');
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    });

    return (
        <StudioLayout
            title="Review queue"
            subtitle="Keyboard-first verification · Use J / K to navigate and A to approve"
        >
            <Head title="Review queue — LanceLens" />

            {items.length === 0 ? (
                <div className="rounded-md border border-hairline bg-paper-white p-12 text-center">
                    <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-verified-tint text-verified">
                        <CheckCircle2 className="h-5 w-5" />
                    </div>
                    <h2 className="mt-3 font-display text-base font-semibold text-ink">
                        Queue is clear
                    </h2>
                    <p className="mt-1 text-xs text-ink-muted">
                        All extracted fields meet your confidence threshold.
                    </p>
                </div>
            ) : (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                    <div className="space-y-2 lg:col-span-4">
                        <div className="flex items-center justify-between px-0.5 text-xs text-ink-muted">
                            <span className="font-semibold">Pending items</span>
                            <span className="font-mono tabular-nums">
                                {Math.min(activeIdx + 1, items.length)} / {items.length}
                            </span>
                        </div>
                        {items.map((item, idx) => {
                            const selected = idx === activeIdx;
                            const pill = getStatusPill(item);
                            return (
                                <button
                                    key={item.extraction_id}
                                    type="button"
                                    onClick={() => setActiveIdx(idx)}
                                    className={`w-full rounded-md border border-l-2 p-3.5 text-left transition-colors duration-100 ${
                                        selected
                                            ? 'border-hairline border-l-navy bg-stone/80'
                                            : 'border-hairline border-l-transparent bg-paper-white hover:border-l-navy/50 hover:bg-stone/40'
                                    }`}
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="truncate text-xs font-semibold text-ink">
                                            {item.field_label}
                                        </span>
                                        <span
                                            className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold ${pill.className}`}
                                        >
                                            {pill.label}
                                        </span>
                                    </div>
                                    <div className="mt-1.5 flex items-baseline justify-between gap-2">
                                        <span className="text-sm font-semibold text-ink tabular-nums">
                                            {item.value_normalized}
                                        </span>
                                        <span className="font-mono text-[11px] text-ink-subtle tabular-nums">
                                            {item.confidence.toFixed(2)}
                                        </span>
                                    </div>
                                    <div className="mt-1.5 flex items-center gap-1.5 font-mono text-[11px] text-ink-subtle">
                                        <FileText className="h-3 w-3 shrink-0" />
                                        <span className="truncate">{item.filename}</span>
                                    </div>
                                </button>
                            );
                        })}
                    </div>

                    {current && activeSource && (
                        <div className="flex flex-col overflow-hidden rounded-md border border-hairline bg-paper-white lg:col-span-8">
                            <header className="flex flex-wrap items-start justify-between gap-3 border-b border-hairline bg-stone/60 px-5 py-4">
                                <div className="min-w-0">
                                    <div className="font-mono text-xs text-ink-muted">
                                        {current.filename} · page {current.page_number}
                                    </div>
                                    <h2 className="mt-0.5 font-display text-lg font-semibold text-ink">
                                        {current.field_label}
                                    </h2>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className="rounded border border-hairline bg-paper-white px-2 py-0.5 font-mono text-[11px] text-ink-muted tabular-nums">
                                        char {current.char_start}–{current.char_end}
                                    </span>
                                    <span
                                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                                            getStatusPill(current).className
                                        }`}
                                    >
                                        {getStatusPill(current).label} ·{' '}
                                        {current.confidence.toFixed(2)}
                                    </span>
                                </div>
                            </header>

                            <div className="flex-1 space-y-5 p-5">
                                {current.conflict_note && (
                                    <div className="flex items-start gap-2.5 rounded-md border border-conflict/30 bg-conflict-tint p-3 text-xs text-conflict-ink">
                                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-conflict" />
                                        <span>{current.conflict_note}</span>
                                    </div>
                                )}

                                <div>
                                    <div className="mb-1.5 flex items-center justify-between text-xs">
                                        <span className="font-semibold text-ink-muted">
                                            Exact source span
                                        </span>
                                        <span className="font-mono text-[11px] text-ink-subtle">
                                            {activeSource.external_uri}
                                        </span>
                                    </div>
                                    <div className="rounded-md border border-hairline bg-paper p-5 text-sm leading-7 whitespace-pre-wrap text-ink">
                                        {activeSource.full_text.slice(0, current.char_start)}
                                        <mark className="rounded-[2px] border-b-2 border-review bg-review-tint px-1 py-0.5 font-semibold text-ink">
                                            {activeSource.full_text.slice(
                                                current.char_start,
                                                current.char_end,
                                            ) || current.value_raw}
                                        </mark>
                                        {activeSource.full_text.slice(current.char_end)}
                                    </div>
                                </div>

                                <div className="space-y-2 border-t border-hairline pt-4">
                                    <label
                                        htmlFor="review-override-input"
                                        className="block text-xs font-semibold text-ink-muted"
                                    >
                                        Normalized value
                                    </label>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <input
                                            id="review-override-input"
                                            type="text"
                                            value={overrideVal}
                                            onChange={(e) => setOverrideVal(e.target.value)}
                                            className="min-w-[220px] flex-1 rounded-md border border-hairline bg-paper-white px-3 py-2 text-sm text-ink tabular-nums outline-none transition-colors duration-100 focus:border-navy focus:ring-1 focus:ring-navy/20"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => decide(current, 'override')}
                                            className="inline-flex items-center gap-1.5 rounded-md border border-hairline bg-stone px-3.5 py-2 text-xs font-semibold text-ink transition-colors duration-100 hover:bg-stone-container"
                                        >
                                            <Pencil className="h-3.5 w-3.5 text-ink-muted" />
                                            Save override
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => decide(current, 'approve')}
                                            className="inline-flex items-center gap-1.5 rounded-md bg-navy px-3.5 py-2 text-xs font-semibold text-white transition-colors duration-100 hover:bg-navy-hover"
                                        >
                                            <Check className="h-3.5 w-3.5" />
                                            Approve (A)
                                        </button>
                                    </div>
                                    <p className="text-xs text-ink-subtle">
                                        Press{' '}
                                        <kbd className="rounded border border-hairline bg-stone px-1 py-0.5 font-mono text-[11px] text-ink">
                                            J
                                        </kbd>{' '}
                                        /{' '}
                                        <kbd className="rounded border border-hairline bg-stone px-1 py-0.5 font-mono text-[11px] text-ink">
                                            K
                                        </kbd>{' '}
                                        to step through {items.length} pending items, or{' '}
                                        <kbd className="rounded border border-hairline bg-stone px-1 py-0.5 font-mono text-[11px] text-ink">
                                            A
                                        </kbd>{' '}
                                        to approve.
                                    </p>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {resolved.length > 0 && (
                <section className="mt-8">
                    <h3 className="mb-2 text-xs font-semibold text-ink-muted">
                        Audit history ({resolved.length})
                    </h3>
                    <div className="overflow-hidden rounded-md border border-hairline bg-paper-white">
                        <div className="overflow-x-auto">
                            <table className="w-full border-collapse text-left text-xs">
                                <thead className="border-b border-hairline bg-stone">
                                    <tr className="text-xs font-semibold text-ink-muted">
                                        <th scope="col" className="px-4 py-2.5">
                                            Document
                                        </th>
                                        <th scope="col" className="px-4 py-2.5">
                                            Field
                                        </th>
                                        <th scope="col" className="px-4 py-2.5">
                                            Value
                                        </th>
                                        <th scope="col" className="px-4 py-2.5">
                                            Status
                                        </th>
                                        <th scope="col" className="px-4 py-2.5 text-right">
                                            Reviewed by
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-hairline">
                                    {resolved.map((r) => {
                                        const pill = getStatusPill(r);
                                        return (
                                            <tr
                                                key={r.extraction_id}
                                                className="transition-colors duration-100 hover:bg-stone/40"
                                            >
                                                <td className="px-4 py-2.5 font-mono text-xs text-ink">
                                                    {r.filename}
                                                </td>
                                                <td className="px-4 py-2.5 text-ink-muted">
                                                    {r.field_label}
                                                </td>
                                                <td className="px-4 py-2.5 font-semibold text-ink tabular-nums">
                                                    {r.value_normalized}
                                                </td>
                                                <td className="px-4 py-2.5">
                                                    <span
                                                        className={`inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold ${pill.className}`}
                                                    >
                                                        {pill.label}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-2.5 text-right text-ink-subtle tabular-nums">
                                                    {r.reviewed_by} · {r.reviewed_at}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </section>
            )}
        </StudioLayout>
    );
}
