import { Head } from '@inertiajs/react';
import { AlertTriangle, ArrowRightLeft, Code2, FileText, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { StudioLayout } from '../../layouts/StudioLayout';
import type { GridRow, GridSummary } from '../../types/lancelens';
import { formatCurrency } from '../../types/lancelens';

interface Props {
    rows: GridRow[];
    summary: GridSummary;
}

export default function PlaybooksIndex({ rows, summary }: Props) {
    const [active, setActive] = useState<'anomalies' | 'compare' | 'brief'>('anomalies');

    const anomalies = rows.filter((r) => r.has_conflict || r.needs_review_count > 0);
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
                    <h3 className="mt-3 font-display text-sm font-semibold text-ink">
                        Anomaly &amp; conflict check
                    </h3>
                    <p className="mt-1 text-xs text-ink-muted">
                        Flags pricing discrepancies, missing clauses, and policy breaches with zero
                        LLMs.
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
                    <h3 className="mt-3 font-display text-sm font-semibold text-ink">
                        Compare matrix
                    </h3>
                    <p className="mt-1 text-xs text-ink-muted">
                        Side-by-side vendor comparison across renewal dates, caps, and payment
                        terms.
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
                        <span className="inline-flex items-center gap-1 rounded-full bg-override-tint px-2 py-0.5 text-[10px] font-semibold text-override">
                            <Sparkles className="h-2.5 w-2.5" /> Code + AI
                        </span>
                    </div>
                    <h3 className="mt-3 font-display text-sm font-semibold text-ink">
                        Executive brief
                    </h3>
                    <p className="mt-1 text-xs text-ink-muted">
                        Exact deterministic spend rollups paired with a grounded renewal risk
                        summary.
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
                                        <span className="font-mono font-semibold text-ink">
                                            {r.filename}
                                        </span>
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
                                    <div
                                        className={`mt-1.5 ${
                                            r.has_conflict ? 'text-conflict-ink' : 'text-review'
                                        }`}
                                    >
                                        {r.annual_value?.conflict_note ||
                                            r.liability_cap?.conflict_note ||
                                            `${r.needs_review_count} field(s) below confidence threshold`}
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
                                        <td className="px-5 py-3 font-semibold text-ink-muted">
                                            {label}
                                        </td>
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
                            <h2 className="font-display text-sm font-semibold text-ink">
                                Q1 2027 Renewal Executive Brief
                            </h2>
                        </div>
                        <div className="space-y-4 p-5 text-sm leading-relaxed">
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                                <div className="rounded-md border border-hairline bg-paper p-3.5">
                                    <div className="text-xs font-medium text-ink-muted">
                                        Committed spend
                                    </div>
                                    <div className="mt-1 font-display text-lg font-bold text-ink tabular-nums">
                                        {formatCurrency(summary.total_annual_value)}
                                    </div>
                                </div>
                                <div className="rounded-md border border-hairline bg-paper p-3.5">
                                    <div className="text-xs font-medium text-ink-muted">
                                        Auto-renew exposure
                                    </div>
                                    <div className="mt-1 font-display text-lg font-bold text-ink tabular-nums">
                                        {formatCurrency(
                                            autoRenewals.reduce(
                                                (a, r) => a + (r.annual_value?.numeric_value ?? 0),
                                                0,
                                            ),
                                        )}
                                    </div>
                                </div>
                                <div className="rounded-md border border-hairline bg-paper p-3.5">
                                    <div className="text-xs font-medium text-ink-muted">
                                        Open review items
                                    </div>
                                    <div className="mt-1 font-display text-lg font-bold text-review tabular-nums">
                                        {summary.review_queue_count}
                                    </div>
                                </div>
                            </div>
                            <p className="text-xs leading-relaxed text-ink-muted">
                                Based on deterministic rollups over{' '}
                                <strong className="text-ink tabular-nums">
                                    {summary.total_documents}
                                </strong>{' '}
                                indexed agreements,{' '}
                                <strong className="text-ink tabular-nums">
                                    {autoRenewals.length}
                                </strong>{' '}
                                contracts are set to auto-renew. Two items require immediate
                                analyst attention before Q1 notices:{' '}
                                <strong className="text-ink">Meridian Data Labs</strong>{' '}
                                (conflicting Exhibit B pricing) and{' '}
                                <strong className="text-ink">Helion AI Technologies</strong> (0.5x
                                liability cap below 1x corporate policy).
                            </p>
                        </div>
                    </div>
                )}
            </section>
        </StudioLayout>
    );
}
