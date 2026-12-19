import { Head, Link } from '@inertiajs/react';
import { AlertTriangle, Bell, CheckCircle2, Code2, Info, ShieldAlert } from 'lucide-react';
import { StudioLayout } from '../../layouts/StudioLayout';
import { formatCurrency } from '../../types/lancelens';

type AlertSeverity = 'critical' | 'warning' | 'info';

interface AlertMatch {
    doc_id: string;
    filename: string;
    vendor: string;
    annual_value: number;
    detail: string;
}

interface AlertRule {
    id: string;
    name: string;
    description: string;
    predicate: string;
    severity: AlertSeverity;
    match_count: number;
    total_exposure: number;
    matches: AlertMatch[];
}

interface Props {
    rules: AlertRule[];
    totalMatches: number;
}

const severityConfig: Record<
    AlertSeverity,
    { label: string; badge: string; border: string; icon: typeof ShieldAlert }
> = {
    critical: {
        label: 'Critical',
        badge: 'bg-conflict-tint text-conflict-ink border-conflict/20',
        border: 'border-l-2 border-hairline border-l-conflict',
        icon: ShieldAlert,
    },
    warning: {
        label: 'Warning',
        badge: 'bg-review-tint text-review border-review/20',
        border: 'border-l-2 border-hairline border-l-review',
        icon: AlertTriangle,
    },
    info: {
        label: 'Info',
        badge: 'bg-verified-tint text-verified border-verified/20',
        border: 'border-l-2 border-hairline border-l-verified',
        icon: Info,
    },
};

export default function AlertsIndex({ rules, totalMatches }: Props) {
    const criticalTriggered = rules.filter(
        (r) => r.severity === 'critical' && r.match_count > 0,
    ).length;

    const uniqueDocExposure = Array.from(
        new Map(rules.flatMap((r) => r.matches).map((m) => [m.doc_id, m.annual_value])).values(),
    ).reduce((sum, val) => sum + val, 0);

    return (
        <StudioLayout
            title="Rule-Based Alerts"
            subtitle="Deterministic zero-LLM policy monitors evaluated directly over indexed contract fields"
            actions={
                <span className="inline-flex items-center gap-1.5 rounded-full border border-verified/20 bg-verified-tint px-2.5 py-1 text-[11px] font-semibold text-verified">
                    <Code2 className="h-3.5 w-3.5" />
                    Zero LLMs · Pure Rust
                </span>
            }
        >
            <Head title="Alerts — LanceLens" />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-md border border-hairline bg-paper-white p-4">
                    <div className="text-xs font-medium text-ink-muted">Active rules</div>
                    <div className="mt-1 font-display text-2xl font-bold text-ink tabular-nums">
                        {rules.length}
                    </div>
                </div>
                <div className="rounded-md border border-hairline bg-paper-white p-4">
                    <div className="text-xs font-medium text-ink-muted">Total matches</div>
                    <div className="mt-1 font-display text-2xl font-bold text-ink tabular-nums">
                        {totalMatches}
                    </div>
                </div>
                <div className="rounded-md border border-hairline bg-paper-white p-4">
                    <div className="text-xs font-medium text-ink-muted">
                        Critical rules triggered
                    </div>
                    <div className="mt-1 font-display text-2xl font-bold text-conflict tabular-nums">
                        {criticalTriggered}
                    </div>
                </div>
                <div className="rounded-md border border-hairline bg-paper-white p-4">
                    <div className="text-xs font-medium text-ink-muted">
                        Unique flagged exposure
                    </div>
                    <div className="mt-1 font-display text-2xl font-bold text-ink tabular-nums">
                        {formatCurrency(uniqueDocExposure)}
                    </div>
                </div>
            </div>

            <div className="mt-5 space-y-4">
                {rules.map((rule) => {
                    const cfg = severityConfig[rule.severity];
                    const SeverityIcon = cfg.icon;

                    return (
                        <section
                            key={rule.id}
                            className={`overflow-hidden rounded-md border bg-paper-white ${
                                rule.match_count > 0 ? cfg.border : 'border-hairline'
                            }`}
                        >
                            <div className="flex flex-col gap-3 border-b border-hairline bg-stone p-5 sm:flex-row sm:items-start sm:justify-between">
                                <div className="min-w-0 space-y-2">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span
                                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${cfg.badge}`}
                                        >
                                            <SeverityIcon className="h-3 w-3" />
                                            {cfg.label}
                                        </span>
                                        <h2 className="font-display text-sm font-semibold text-ink">
                                            {rule.name}
                                        </h2>
                                        <span className="rounded border border-hairline bg-paper-white px-1.5 py-0.5 font-mono text-[11px] font-medium text-ink-muted tabular-nums">
                                            {rule.match_count}{' '}
                                            {rule.match_count === 1 ? 'match' : 'matches'}
                                        </span>
                                    </div>
                                    <p className="text-xs text-ink-muted">{rule.description}</p>
                                    <div className="inline-flex max-w-full items-center gap-1.5 overflow-x-auto rounded border border-hairline bg-paper-white px-2.5 py-1 font-mono text-[11px] text-navy">
                                        <Bell className="h-3 w-3 shrink-0 text-ink-subtle" />
                                        <code className="whitespace-nowrap">{rule.predicate}</code>
                                    </div>
                                </div>

                                <div className="shrink-0 sm:text-right">
                                    <div className="text-[11px] font-semibold tracking-wide text-ink-subtle uppercase">
                                        Rule exposure
                                    </div>
                                    <div className="mt-0.5 font-display text-xl font-bold text-ink tabular-nums">
                                        {formatCurrency(rule.total_exposure)}
                                    </div>
                                </div>
                            </div>

                            {rule.matches.length === 0 ? (
                                <div className="flex items-center gap-2 px-5 py-4 text-xs text-ink-muted">
                                    <CheckCircle2 className="h-4 w-4 text-verified" />
                                    <span>No documents currently match this rule.</span>
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full border-collapse text-left text-xs">
                                        <thead className="border-b border-hairline bg-paper text-[11px] tracking-wide text-ink-muted uppercase">
                                            <tr>
                                                <th className="px-5 py-2.5 font-semibold">
                                                    Vendor / Document
                                                </th>
                                                <th className="px-5 py-2.5 font-semibold">
                                                    Match detail
                                                </th>
                                                <th className="px-5 py-2.5 text-right font-semibold">
                                                    Annual value
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-hairline">
                                            {rule.matches.map((match) => (
                                                <tr
                                                    key={`${rule.id}-${match.doc_id}`}
                                                    className="transition hover:bg-stone/60"
                                                >
                                                    <td className="px-5 py-3">
                                                        <div className="font-semibold text-ink">
                                                            {match.vendor}
                                                        </div>
                                                        <Link
                                                            href={
                                                                rule.id ===
                                                                'open-conflicts-low-confidence'
                                                                    ? '/review'
                                                                    : '/'
                                                            }
                                                            className="font-mono text-[11px] text-navy hover:underline"
                                                        >
                                                            {match.filename}
                                                        </Link>
                                                    </td>
                                                    <td className="px-5 py-3 text-ink-muted">
                                                        {match.detail}
                                                    </td>
                                                    <td className="px-5 py-3 text-right font-mono font-semibold text-ink tabular-nums">
                                                        {formatCurrency(match.annual_value)}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </section>
                    );
                })}
            </div>
        </StudioLayout>
    );
}
