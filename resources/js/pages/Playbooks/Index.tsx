import { Head } from '@inertiajs/react';
import { AlertTriangle, ArrowRightLeft, Code2, FileText } from 'lucide-react';
import { useState } from 'react';
import { StudioLayout } from '../../layouts/StudioLayout';
import type { GridRow, GridSummary } from '../../types/lancelens';
import { formatCurrency } from '../../types/lancelens';

interface Props {
    rows: GridRow[];
    summary: GridSummary;
}

function describeIssue(row: GridRow): string {
    const note = [
        row.vendor,
        row.annual_value,
        row.renewal_date,
        row.auto_renew,
        row.liability_cap,
        row.payment_terms,
    ].find((field) => field?.conflict_note)?.conflict_note;
    return note ?? (row.needs_review_count > 0 ? `${row.needs_review_count} field(s) need review` : 'Has a conflict');
}

export default function PlaybooksIndex({ rows, summary }: Props) {
    const [active, setActive] = useState<'anomalies' | 'compare' | 'brief'>('anomalies');

    const anomalies = rows.filter((r) => r.has_conflict || r.needs_review_count > 0);
    const unreviewedAmounts = rows.filter((r) => r.annual_value?.review_status === 'needs_review').length;
    const autoRenewals = rows.filter((r) => r.auto_renew?.value_normalized === 'Yes');

    return (
        <StudioLayout
            title="Analyst Playbooks"
            subtitle="One-click workflows combining deterministic code with Local AI / BYOK synthesis"
        >
            <Head title="Playbooks — LanceLens" />

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <button
                    type="button"
                    onClick={() => setActive('anomalies')}
                    className={`rounded-md border p-4 text-left transition ${
                        active === 'anomalies'
                            ? 'border-2 border-navy bg-paper-white'
                            : 'border-hairline bg-paper-white hover:bg-stone/70'
                    }`}
                >
                    <div className="flex items-center justify-between">
                        <AlertTriangle className="h-4 w-4 text-review" />
                        <span className="inline-flex items-center gap-1 rounded-full bg-verified-tint px-2 py-0.5 text-[10px] font-semibold text-verified">
                            <Code2 className="h-2.5 w-2.5" /> Deterministic
                        </span>
                    </div>
                    <h3 className="mt-3 font-display text-sm font-semibold text-ink">Anomaly &amp; conflict check</h3>
                    <p className="mt-1 text-xs text-ink-muted">
                        Flags pricing discrepancies, missing clauses, and policy breaches with zero LLMs.
                    </p>
                </button>

                <button
                    type="button"
                    onClick={() => setActive('compare')}
                    className={`rounded-md border p-4 text-left transition ${
                        active === 'compare'
                            ? 'border-2 border-navy bg-paper-white'
                            : 'border-hairline bg-paper-white hover:bg-stone/70'
                    }`}
                >
                    <div className="flex items-center justify-between">
                        <ArrowRightLeft className="h-4 w-4 text-navy" />
                        <span className="inline-flex items-center gap-1 rounded-full bg-verified-tint px-2 py-0.5 text-[10px] font-semibold text-verified">
                            <Code2 className="h-2.5 w-2.5" /> Deterministic
                        </span>
                    </div>
                    <h3 className="mt-3 font-display text-sm font-semibold text-ink">Compare matrix</h3>
                    <p className="mt-1 text-xs text-ink-muted">
                        Side-by-side vendor comparison across renewal dates, caps, and payment terms.
                    </p>
                </button>

                <button
                    type="button"
                    onClick={() => setActive('brief')}
                    className={`rounded-md border p-4 text-left transition ${
                        active === 'brief'
                            ? 'border-2 border-navy bg-paper-white'
                            : 'border-hairline bg-paper-white hover:bg-stone/70'
                    }`}
                >
                    <div className="flex items-center justify-between">
                        <FileText className="h-4 w-4 text-override" />
                        <span className="inline-flex items-center gap-1 rounded-full bg-verified-tint px-2 py-0.5 text-[10px] font-semibold text-verified">
                            <Code2 className="h-2.5 w-2.5" /> Deterministic
                        </span>
                    </div>
                    <h3 className="mt-3 font-display text-sm font-semibold text-ink">Executive brief</h3>
                    <p className="mt-1 text-xs text-ink-muted">
                        Spend, renewals and open issues, calculated from this collection.
                    </p>
                </button>
            </div>

            <section className="mt-5 overflow-hidden rounded-md border border-hairline bg-paper-white">
                {active === 'anomalies' && (
                    <div>
                        <div className="flex items-center justify-between border-b border-hairline bg-stone px-5 py-3">
                            <h2 className="font-display text-sm font-semibold text-ink">
                                Flagged documents ({anomalies.length})
                            </h2>
                            <span className="rounded-full bg-review-tint px-2.5 py-0.5 text-[11px] font-semibold text-review tabular-nums">
                                {anomalies.length} need review
                            </span>
                        </div>
                        <div className="space-y-3 p-5">
                            {anomalies.map((r) => (
                                <div
                                    key={r.doc_id}
                                    className={`rounded-md border p-3.5 text-xs ${
                                        r.has_conflict
                                            ? 'border-conflict/25 bg-conflict-tint/45'
                                            : 'border-review/25 bg-review-tint/60'
                                    }`}
                                >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span className="font-mono font-semibold text-ink">{r.filename}</span>
                                        <span
                                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                                r.has_conflict
                                                    ? 'bg-conflict-tint text-conflict-ink'
                                                    : 'bg-review-tint text-review'
                                            }`}
                                        >
                                            {r.has_conflict ? 'Conflict' : 'Needs Review'}
                                        </span>
                                    </div>
                                    <div className={`mt-1.5 ${r.has_conflict ? 'text-conflict-ink' : 'text-review'}`}>
                                        {describeIssue(r)}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {active === 'compare' && (
                    <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-left text-xs">
                            <thead className="border-b border-hairline bg-stone text-[11px] tracking-wide text-ink-muted uppercase">
                                <tr>
                                    <th className="px-5 py-3 font-semibold">Field</th>
                                    {rows.slice(0, 4).map((r) => (
                                        <th key={r.doc_id} className="px-4 py-3 font-semibold">
                                            {r.vendor?.value_normalized ?? r.filename}
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-hairline">
                                {(
                                    [
                                        ['Annual Value', (r: GridRow) => r.annual_value?.value_normalized],
                                        ['Renewal Date', (r: GridRow) => r.renewal_date?.value_normalized],
                                        ['Auto-Renew', (r: GridRow) => r.auto_renew?.value_normalized],
                                        ['Liability Cap', (r: GridRow) => r.liability_cap?.value_normalized],
                                        ['Payment Terms', (r: GridRow) => r.payment_terms?.value_normalized],
                                    ] as const
                                ).map(([label, getter]) => (
                                    <tr key={label} className="transition hover:bg-paper">
                                        <td className="px-5 py-3 font-semibold text-ink-muted">{label}</td>
                                        {rows.slice(0, 4).map((r) => (
                                            <td
                                                key={r.doc_id}
                                                className="px-4 py-3 font-mono font-medium text-ink tabular-nums"
                                            >
                                                {getter(r) ?? '—'}
                                            </td>
                                        ))}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                {active === 'brief' && (
                    <div>
                        <div className="border-b border-hairline bg-stone px-5 py-3">
                            <h2 className="font-display text-sm font-semibold text-ink">Renewal brief</h2>
                        </div>
                        <div className="space-y-4 p-5 text-sm leading-relaxed">
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                <div className="rounded-md border border-hairline bg-paper p-3.5">
                                    <div className="text-xs font-medium text-ink-muted">Committed spend</div>
                                    <div className="mt-1 font-display text-lg font-bold text-ink tabular-nums">
                                        {formatCurrency(summary.total_annual_value)}
                                    </div>
                                </div>
                                <div className="rounded-md border border-hairline bg-paper p-3.5">
                                    <div className="text-xs font-medium text-ink-muted">Auto-renew exposure</div>
                                    <div className="mt-1 font-display text-lg font-bold text-ink tabular-nums">
                                        {formatCurrency(
                                            autoRenewals.reduce((a, r) => a + (r.annual_value?.numeric_value ?? 0), 0),
                                        )}
                                    </div>
                                </div>
                                <div className="rounded-md border border-hairline bg-paper p-3.5">
                                    <div className="text-xs font-medium text-ink-muted">Open review items</div>
                                    <div className="mt-1 font-display text-lg font-bold text-review tabular-nums">
                                        {summary.review_queue_count}
                                    </div>
                                </div>
                            </div>
                            <p className="text-xs leading-relaxed text-ink-muted">
                                Documents in this collection:{' '}
                                <strong className="text-ink tabular-nums">{summary.total_documents}</strong>. Set to
                                auto-renew: <strong className="text-ink tabular-nums">{autoRenewals.length}</strong>.
                                {unreviewedAmounts > 0 && (
                                    <>
                                        {' '}
                                        Amounts not reviewed yet, but included in the totals above:{' '}
                                        <strong className="text-review tabular-nums">{unreviewedAmounts}</strong>.
                                    </>
                                )}
                            </p>
                            {anomalies.length > 0 && (
                                <div className="text-xs leading-relaxed text-ink-muted">
                                    <h3 className="font-semibold text-ink">Needs attention</h3>
                                    <ul className="mt-1 list-disc space-y-1 pl-4">
                                        {anomalies.map((r) => (
                                            <li key={r.doc_id}>
                                                <strong className="text-ink">
                                                    {r.vendor?.value_normalized ?? r.filename}
                                                </strong>
                                                : {describeIssue(r)}
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </section>
        </StudioLayout>
    );
}
