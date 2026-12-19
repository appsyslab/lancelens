import { Head, Link } from '@inertiajs/react';
import {
    AlertTriangle,
    Download,
    Pencil,
    Search,
    Upload,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { SpanInspector } from '../../components/SpanInspector';
import { StudioLayout } from '../../layouts/StudioLayout';
import type {
    ExtractedField,
    GridRow,
    GridSummary,
    SourceDocument,
} from '../../types/lancelens';
import { formatCurrency } from '../../types/lancelens';

interface Props {
    rows: GridRow[];
    summary: GridSummary;
    sources: SourceDocument[];
    tableVersion: number;
}

type FilterKey = 'all' | 'review' | 'auto_renew' | 'level1';

function getRowProvenance(row: GridRow): { label: string; className: string } {
    const fields = [
        row.vendor,
        row.annual_value,
        row.renewal_date,
        row.auto_renew,
        row.liability_cap,
        row.payment_terms,
    ];
    const hasOverride = fields.some((f) => f?.review_status === 'overridden');
    if (hasOverride) {
        return {
            label: 'Manual',
            className: 'bg-override-tint text-override border-override/25',
        };
    }
    if (row.parse_level === 'level2_landmark') {
        return {
            label: 'Landmark-1',
            className:
                row.needs_review_count > 0
                    ? 'bg-stone text-ink-muted border-hairline'
                    : 'bg-verified-tint text-verified border-verified/20',
        };
    }
    return {
        label: 'L1',
        className: 'bg-verified-tint text-verified border-verified/20',
    };
}

export default function CollectionsIndex({ rows, summary, sources, tableVersion }: Props) {
    const [search, setSearch] = useState('');
    const [filter, setFilter] = useState<FilterKey>('all');
    const [selectedField, setSelectedField] = useState<ExtractedField | null>(null);

    const sourceMap = useMemo(() => {
        const map = new Map<string, SourceDocument>();
        for (const s of sources) map.set(s.doc_id, s);
        return map;
    }, [sources]);

    const filteredRows = useMemo(() => {
        const q = search.trim().toLowerCase();
        return rows.filter((row) => {
            if (filter === 'review' && row.needs_review_count === 0 && !row.has_conflict) {
                return false;
            }
            if (filter === 'auto_renew' && row.auto_renew?.value_normalized !== 'Yes') {
                return false;
            }
            if (filter === 'level1' && row.parse_level !== 'level1_deterministic') {
                return false;
            }
            if (!q) return true;
            return (
                row.filename.toLowerCase().includes(q) ||
                row.vendor?.value_normalized.toLowerCase().includes(q) ||
                row.payment_terms?.value_normalized.toLowerCase().includes(q) ||
                row.liability_cap?.value_normalized.toLowerCase().includes(q)
            );
        });
    }, [rows, search, filter]);

    const reviewRowCount = useMemo(
        () => rows.filter((r) => r.needs_review_count > 0 || r.has_conflict).length,
        [rows],
    );

    const filteredTotalValue = useMemo(
        () => filteredRows.reduce((acc, r) => acc + (r.annual_value?.numeric_value ?? 0), 0),
        [filteredRows],
    );

    const filteredAvgValue = useMemo(
        () => (filteredRows.length > 0 ? filteredTotalValue / filteredRows.length : 0),
        [filteredRows.length, filteredTotalValue],
    );

    const exportCsv = () => {
        const header = [
            'filename',
            'vendor',
            'annual_value',
            'renewal_date',
            'auto_renew',
            'liability_cap',
            'payment_terms',
            'storage_mode',
            'parse_level',
        ];
        const lines = [header.join(',')];
        for (const r of filteredRows) {
            lines.push(
                [
                    r.filename,
                    r.vendor?.value_normalized ?? '',
                    r.annual_value?.numeric_value ?? '',
                    r.renewal_date?.value_normalized ?? '',
                    r.auto_renew?.value_normalized ?? '',
                    r.liability_cap?.value_normalized ?? '',
                    r.payment_terms?.value_normalized ?? '',
                    r.storage_mode,
                    r.parse_level,
                ]
                    .map((v) => `"${String(v).replaceAll('"', '""')}"`)
                    .join(','),
            );
        }
        const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `saas_contracts_v${tableVersion}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const activeSource = selectedField ? sourceMap.get(selectedField.doc_id) ?? null : null;

    return (
        <StudioLayout
            title="Lens Grid"
            subtitle="Structured records over your documents · Click any cell to inspect its exact source span"
            actions={
                <>
                    <button
                        type="button"
                        onClick={exportCsv}
                        className="inline-flex items-center gap-1.5 rounded-md border border-hairline bg-paper-white px-3 py-1.5 text-xs font-semibold text-ink transition-colors duration-100 hover:bg-stone"
                    >
                        <Download className="h-3.5 w-3.5 text-ink-muted" />
                        Export CSV
                    </button>
                    <Link
                        href="/sources"
                        className="inline-flex items-center gap-1.5 rounded-md bg-navy px-3 py-1.5 text-xs font-semibold text-white transition-colors duration-100 hover:bg-navy-hover"
                    >
                        <Upload className="h-3.5 w-3.5" />
                        Add documents
                    </Link>
                </>
            }
        >
            <Head title="Lens Grid — LanceLens" />

            <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-md border border-hairline bg-paper-white px-4 py-3.5">
                    <div className="text-xs font-semibold text-ink-muted">Total annual value</div>
                    <div className="mt-1 font-display text-2xl font-bold tracking-tight text-ink tabular-nums">
                        {formatCurrency(summary.total_annual_value)}
                    </div>
                    <div className="mt-1 text-xs text-ink-subtle tabular-nums">
                        Avg {formatCurrency(summary.avg_annual_value)} · Deterministic sum
                    </div>
                </div>

                <div className="rounded-md border border-hairline bg-paper-white px-4 py-3.5">
                    <div className="text-xs font-semibold text-ink-muted">Documents indexed</div>
                    <div className="mt-1 font-display text-2xl font-bold tracking-tight text-ink tabular-nums">
                        {summary.total_documents}
                    </div>
                    <div className="mt-1 text-xs text-ink-subtle tabular-nums">
                        {summary.inline_count} inline · {summary.uri_ref_count} URI (&ge;5 MB)
                    </div>
                </div>

                <div className="rounded-md border border-hairline bg-paper-white px-4 py-3.5">
                    <div className="text-xs font-semibold text-ink-muted">Verified coverage</div>
                    <div className="mt-1 font-display text-2xl font-bold tracking-tight text-verified tabular-nums">
                        {summary.verified_percent.toFixed(0)}%
                    </div>
                    <div className="mt-1 text-xs text-ink-subtle tabular-nums">
                        {summary.auto_renew_count} auto-renewing contracts
                    </div>
                </div>

                <Link
                    href="/review"
                    className="group rounded-md border border-hairline bg-paper-white px-4 py-3.5 transition-colors duration-100 hover:border-review/45 hover:bg-review-tint/30"
                >
                    <div className="flex items-center justify-between text-xs font-semibold text-ink-muted">
                        <span>Needs review</span>
                        <AlertTriangle className="h-3.5 w-3.5 text-review" />
                    </div>
                    <div className="mt-1 font-display text-2xl font-bold tracking-tight text-review tabular-nums">
                        {summary.review_queue_count}
                    </div>
                    <div className="mt-1 text-xs text-ink-subtle tabular-nums">
                        {summary.conflict_count} conflicts / policy alerts
                    </div>
                </Link>
            </section>

            <section className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => setFilter('all')}
                        className={`rounded-full px-3 py-1 text-xs font-semibold tabular-nums transition-colors duration-100 ${
                            filter === 'all'
                                ? 'bg-navy text-white'
                                : 'border border-hairline bg-paper-white text-ink-muted hover:bg-stone'
                        }`}
                    >
                        All {rows.length} docs
                    </button>
                    <button
                        type="button"
                        onClick={() => setFilter('review')}
                        className={`rounded-full px-3 py-1 text-xs font-semibold tabular-nums transition-colors duration-100 ${
                            filter === 'review'
                                ? 'bg-review text-white'
                                : 'border border-review/25 bg-review-tint text-review hover:border-review/50'
                        }`}
                    >
                        Needs review ({reviewRowCount})
                    </button>
                    <button
                        type="button"
                        onClick={() => setFilter('auto_renew')}
                        className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors duration-100 ${
                            filter === 'auto_renew'
                                ? 'bg-navy text-white'
                                : 'border border-hairline bg-paper-white text-ink-muted hover:bg-stone'
                        }`}
                    >
                        Auto-renew = Yes
                    </button>
                    <button
                        type="button"
                        onClick={() => setFilter('level1')}
                        className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors duration-100 ${
                            filter === 'level1'
                                ? 'bg-navy text-white'
                                : 'border border-hairline bg-paper-white text-ink-muted hover:bg-stone'
                        }`}
                    >
                        L1 deterministic
                    </button>
                </div>

                <div className="relative w-full max-w-xs">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-ink-subtle" />
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Filter vendor, file, terms…"
                        className="w-full rounded-md border border-hairline bg-paper-white py-1.5 pr-3 pl-8 text-xs text-ink placeholder:text-ink-subtle outline-none transition-colors duration-100 focus:border-navy focus:ring-1 focus:ring-navy/20"
                    />
                </div>
            </section>

            <section className="mt-3 overflow-hidden rounded-md border border-hairline bg-paper-white">
                <div className="max-h-[calc(100vh-20rem)] overflow-auto">
                    <table className="w-full border-collapse text-left text-xs">
                        <thead className="sticky top-0 z-10 border-b border-hairline bg-stone">
                            <tr className="text-xs font-semibold text-ink-muted">
                                <th scope="col" className="px-3.5 py-2.5">
                                    Document
                                </th>
                                <th scope="col" className="px-3.5 py-2.5">
                                    Vendor
                                </th>
                                <th scope="col" className="px-3.5 py-2.5 text-right">
                                    Annual value
                                </th>
                                <th scope="col" className="px-3.5 py-2.5">
                                    Renewal
                                </th>
                                <th scope="col" className="px-3.5 py-2.5">
                                    Auto-renew
                                </th>
                                <th scope="col" className="px-3.5 py-2.5">
                                    Liability cap
                                </th>
                                <th scope="col" className="px-3.5 py-2.5">
                                    Payment terms
                                </th>
                                <th scope="col" className="px-3.5 py-2.5">
                                    Provenance
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-hairline bg-paper-white">
                            {filteredRows.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={8}
                                        className="px-4 py-10 text-center text-xs text-ink-subtle"
                                    >
                                        No documents match the current filter.
                                    </td>
                                </tr>
                            ) : (
                                filteredRows.map((row) => {
                                    const isActive = selectedField?.doc_id === row.doc_id;
                                    const provenance = getRowProvenance(row);
                                    return (
                                        <tr
                                            key={row.doc_id}
                                            aria-selected={isActive}
                                            className={`border-l-2 transition-colors duration-100 ${
                                                isActive
                                                    ? 'border-l-navy bg-stone/80'
                                                    : 'border-l-transparent hover:border-l-navy/70 hover:bg-stone/50'
                                            }`}
                                        >
                                            <td className="px-3.5 py-2.5">
                                                <div className="font-mono text-xs font-medium text-ink">
                                                    {row.filename}
                                                </div>
                                                <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[11px] text-ink-subtle tabular-nums">
                                                    <span>{row.source_type}</span>
                                                    <span>·</span>
                                                    <span>{row.storage_mode}</span>
                                                    <span>·</span>
                                                    <span>{row.page_count}p</span>
                                                </div>
                                            </td>
                                            <Cell
                                                field={row.vendor}
                                                selectedId={selectedField?.extraction_id}
                                                onSelect={setSelectedField}
                                                emphasis
                                            />
                                            <Cell
                                                field={row.annual_value}
                                                selectedId={selectedField?.extraction_id}
                                                onSelect={setSelectedField}
                                                align="right"
                                                tabular
                                            />
                                            <Cell
                                                field={row.renewal_date}
                                                selectedId={selectedField?.extraction_id}
                                                onSelect={setSelectedField}
                                                tabular
                                                muted
                                            />
                                            <Cell
                                                field={row.auto_renew}
                                                selectedId={selectedField?.extraction_id}
                                                onSelect={setSelectedField}
                                            />
                                            <Cell
                                                field={row.liability_cap}
                                                selectedId={selectedField?.extraction_id}
                                                onSelect={setSelectedField}
                                            />
                                            <Cell
                                                field={row.payment_terms}
                                                selectedId={selectedField?.extraction_id}
                                                onSelect={setSelectedField}
                                            />
                                            <td className="px-3.5 py-2.5">
                                                <span
                                                    className={`inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[11px] font-medium ${provenance.className}`}
                                                >
                                                    {provenance.label}
                                                </span>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </section>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 px-0.5 text-xs text-ink-muted">
                <div className="flex flex-wrap items-center gap-4">
                    <span className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-verified" />
                        <span>Verified</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-review" />
                        <span>Needs review (&lt;0.85)</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-override" />
                        <span>Overridden</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-conflict" />
                        <span>Conflict</span>
                    </span>
                </div>
                <span className="font-mono text-[11px] text-ink-subtle tabular-nums">
                    extractions.lance · v{tableVersion}
                </span>
            </div>

            <footer className="mt-3 flex flex-wrap items-center justify-between gap-4 rounded-md border border-hairline bg-stone px-4 py-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1 tabular-nums">
                    <div>
                        <span className="text-ink-subtle">Count: </span>
                        <span className="font-semibold text-ink">
                            {filteredRows.length} docs
                        </span>
                    </div>
                    <div>
                        <span className="text-ink-subtle">Sum: </span>
                        <span className="font-semibold text-ink">
                            {formatCurrency(filteredTotalValue)}
                        </span>
                    </div>
                    <div>
                        <span className="text-ink-subtle">Avg: </span>
                        <span className="font-semibold text-ink">
                            {formatCurrency(filteredAvgValue)}
                        </span>
                    </div>
                    <div>
                        <span className="text-ink-subtle">Verified: </span>
                        <span className="font-semibold text-verified">
                            {summary.verified_percent.toFixed(0)}%
                        </span>
                    </div>
                </div>
                <span className="font-mono text-[11px] text-ink-subtle">
                    Deterministic Arrow rollups (0 LLMs)
                </span>
            </footer>

            <SpanInspector
                field={selectedField}
                source={activeSource}
                onClose={() => setSelectedField(null)}
            />
        </StudioLayout>
    );
}

function Cell({
    field,
    selectedId,
    onSelect,
    align = 'left',
    tabular = false,
    emphasis = false,
    muted = false,
}: {
    field: ExtractedField | null;
    selectedId?: string;
    onSelect: (f: ExtractedField) => void;
    align?: 'left' | 'right';
    tabular?: boolean;
    emphasis?: boolean;
    muted?: boolean;
}) {
    if (!field) {
        return <td className="px-3.5 py-2.5 text-ink-subtle">—</td>;
    }

    const isSelected = selectedId === field.extraction_id;
    const isConflict = Boolean(field.conflict_note);
    const isReview = field.review_status === 'needs_review';
    const isOverridden = field.review_status === 'overridden';
    const isVerified =
        field.review_status === 'approved' || field.origin === 'human_verified';

    let cellTone = emphasis
        ? 'font-semibold text-ink hover:bg-stone-container/80'
        : muted
          ? 'text-ink-muted hover:bg-stone-container/80'
          : 'text-ink hover:bg-stone-container/80';

    if (isConflict) {
        cellTone = 'border border-conflict/35 bg-conflict-tint font-semibold text-conflict-ink';
    } else if (isReview) {
        cellTone = 'border border-review/35 bg-review-tint font-semibold text-review';
    } else if (isOverridden) {
        cellTone = 'border border-override/30 bg-override-tint font-semibold text-override';
    }

    return (
        <td className={`px-3.5 py-2.5 ${align === 'right' ? 'text-right' : ''}`}>
            <button
                type="button"
                onClick={() => onSelect(field)}
                className={`inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 text-left text-xs transition-colors duration-100 ${
                    tabular ? 'tabular-nums' : ''
                } ${cellTone} ${isSelected ? 'ring-1 ring-navy' : ''}`}
            >
                {!isConflict && !isReview && !isOverridden && isVerified && (
                    <span
                        className="h-1.5 w-1.5 shrink-0 rounded-full bg-verified"
                        aria-label="Verified"
                    />
                )}
                {isOverridden && <Pencil className="h-3 w-3 shrink-0" />}
                <span>{field.value_normalized}</span>
                {isReview && !isConflict && (
                    <span className="font-mono text-[11px] font-medium opacity-85 tabular-nums">
                        {field.confidence.toFixed(2)}
                    </span>
                )}
                {isConflict && <AlertTriangle className="h-3 w-3 shrink-0" />}
            </button>
        </td>
    );
}
