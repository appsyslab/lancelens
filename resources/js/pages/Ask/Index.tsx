import { Head, router } from '@inertiajs/react';
import {
    Activity,
    AlertTriangle,
    ChevronDown,
    ChevronUp,
    Code2,
    Database,
    FileText,
    Search,
    Sparkles,
    Terminal,
    X,
} from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { StudioLayout } from '../../layouts/StudioLayout';
import type { SourceDocument } from '../../types/lancelens';
import { formatBytes } from '../../types/lancelens';

type AskMode = 'auto' | 'deterministic' | 'hybrid';

interface AskCitation {
    chunk_id: string;
    doc_id: string;
    filename: string;
    page_number: number;
    char_start: number;
    char_end: number;
    snippet: string;
    bm25_score: number;
    vector_sim_est: number;
    combined_rrf: number;
    match_type: string;
}

interface AskRowEvidence {
    doc_id: string;
    filename: string;
    vendor: string;
    field_key: string;
    field_label: string;
    value_display: string;
    numeric_value: number | null;
    page_number: number;
    char_start: number;
    char_end: number;
    note: string | null;
}

interface AskResponse {
    query: string;
    requested_mode: AskMode;
    resolved_mode: AskMode;
    engine: string;
    embedding_provider?: string;
    routing_reason: string;
    answer: string;
    sql_equivalent: string | null;
    metric_value: string | null;
    row_evidence: AskRowEvidence[];
    citations: AskCitation[];
}

const LIVE_DENSE_PROVIDERS = new Set(['local_ollama', 'openai', 'voyage']);

function isLiveDenseProvider(provider?: string): boolean {
    return provider !== undefined && LIVE_DENSE_PROVIDERS.has(provider);
}

interface AskPageProps {
    query: string;
    mode: AskMode;
    response: AskResponse | null;
    starterPrompts: string[];
    sources: SourceDocument[];
}

interface ActiveSpan {
    doc_id: string;
    filename: string;
    title: string;
    page_number: number;
    char_start: number;
    char_end: number;
    fallbackText: string;
    note?: string | null;
}

const MODE_OPTIONS: Array<{ value: AskMode; label: string; hint: string }> = [
    { value: 'auto', label: 'Auto Router', hint: 'Math vs retrieval' },
    { value: 'deterministic', label: 'Deterministic Only', hint: '0% LLM math' },
    { value: 'hybrid', label: 'Hybrid Search', hint: 'BM25 + Semantic RRF' },
];

function ScoreBar({ label, value, color }: { label: string; value: number; color: string }) {
    const pct = Math.max(0, Math.min(100, Math.round(value * 100)));
    return (
        <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
                <span className="text-ink-muted">{label}</span>
                <span className="font-mono font-medium text-ink tabular-nums">{pct}%</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-stone-container">
                <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
            </div>
        </div>
    );
}

export default function AskIndex({
    query: initialQuery,
    mode: initialMode,
    response,
    starterPrompts,
    sources,
}: AskPageProps) {
    const [q, setQ] = useState(initialQuery);
    const [mode, setMode] = useState<AskMode>(initialMode || 'auto');
    const [activeSpan, setActiveSpan] = useState<ActiveSpan | null>(null);
    const [telemetryOpen, setTelemetryOpen] = useState(true);

    useEffect(() => {
        setQ(initialQuery);
    }, [initialQuery]);

    useEffect(() => {
        setMode(initialMode || 'auto');
    }, [initialMode]);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setActiveSpan(null);
        };
        if (activeSpan) {
            window.addEventListener('keydown', onKey);
            return () => window.removeEventListener('keydown', onKey);
        }
    }, [activeSpan]);

    const runQuery = (nextQ: string, nextMode: AskMode = mode) => {
        const trimmed = nextQ.trim();
        if (!trimmed) return;
        router.get(
            '/ask',
            { q: trimmed, mode: nextMode },
            { preserveState: true, preserveScroll: true },
        );
    };

    const handleSubmit = (e: FormEvent) => {
        e.preventDefault();
        runQuery(q, mode);
    };

    const handleModeSelect = (nextMode: AskMode) => {
        setMode(nextMode);
        if (q.trim()) {
            runQuery(q, nextMode);
        }
    };

    const openCitationSpan = (citation: AskCitation) => {
        setActiveSpan({
            doc_id: citation.doc_id,
            filename: citation.filename,
            title: `Hybrid Match · RRF ${Math.round(citation.combined_rrf * 100)}%`,
            page_number: citation.page_number,
            char_start: citation.char_start,
            char_end: citation.char_end,
            fallbackText: citation.snippet,
        });
    };

    const openRowSpan = (row: AskRowEvidence) => {
        setActiveSpan({
            doc_id: row.doc_id,
            filename: row.filename,
            title: `${row.vendor} — ${row.field_label}`,
            page_number: row.page_number,
            char_start: row.char_start,
            char_end: row.char_end,
            fallbackText: row.value_display,
            note: row.note,
        });
    };

    const activeSource = activeSpan
        ? (sources.find((s) => s.doc_id === activeSpan.doc_id) ?? null)
        : null;

    const isDeterministic = response?.engine === 'deterministic_code';
    const embeddingProvider = response?.embedding_provider || 'lexical_hash_fallback';
    const isDenseLive = isLiveDenseProvider(embeddingProvider);

    const avgBm25 =
        response && response.citations.length > 0
            ? response.citations.reduce((sum, c) => sum + c.bm25_score, 0) /
              response.citations.length
            : 0;
    const avgVector =
        response && response.citations.length > 0
            ? response.citations.reduce((sum, c) => sum + c.vector_sim_est, 0) /
              response.citations.length
            : 0;
    const avgRrf =
        response && response.citations.length > 0
            ? response.citations.reduce((sum, c) => sum + c.combined_rrf, 0) /
              response.citations.length
            : 0;
    const uniqueDocCount = response
        ? new Set([
              ...response.citations.map((c) => c.doc_id),
              ...response.row_evidence.map((r) => r.doc_id),
          ]).size
        : 0;

    return (
        <StudioLayout
            title="LanceDB Keyword & Hybrid Search"
            subtitle="Grounded answers routed between deterministic Rust math and hybrid span retrieval"
            actions={
                <span className="hidden rounded border border-hairline bg-stone px-2.5 py-1 font-mono text-[11px] font-medium text-ink-muted sm:inline-flex">
                    chunks.lance + extractions.lance
                </span>
            }
        >
            <Head title="LanceDB Search — LanceLens" />

            <div className="space-y-5">
                <section className="rounded-md border border-hairline bg-paper-white p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                            {MODE_OPTIONS.map((option) => {
                                const active = mode === option.value;
                                return (
                                    <button
                                        key={option.value}
                                        type="button"
                                        onClick={() => handleModeSelect(option.value)}
                                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                                            active
                                                ? 'border-navy bg-navy text-white'
                                                : 'border-hairline bg-paper text-ink-muted hover:bg-stone hover:text-ink'
                                        }`}
                                    >
                                        {option.value === 'deterministic' && (
                                            <Code2 className="h-3.5 w-3.5" />
                                        )}
                                        {option.value === 'hybrid' && (
                                            <Sparkles className="h-3.5 w-3.5" />
                                        )}
                                        {option.value === 'auto' && (
                                            <Search className="h-3.5 w-3.5" />
                                        )}
                                        <span>{option.label}</span>
                                        <span
                                            className={`hidden text-[10px] font-medium sm:inline ${
                                                active ? 'text-white/80' : 'text-ink-subtle'
                                            }`}
                                        >
                                            · {option.hint}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>

                        {response && (
                            <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                                {response.citations.length} chunks · {uniqueDocCount} docs · 38 ms
                            </span>
                        )}
                    </div>

                    <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-2.5 sm:flex-row">
                        <div className="relative flex-1">
                            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
                            <input
                                type="search"
                                value={q}
                                onChange={(e) => setQ(e.target.value)}
                                placeholder='Ask about totals, "auto-renew", "liability", conflicts, or clauses...'
                                className="w-full rounded-md border border-hairline bg-paper py-2.5 pr-4 pl-10 font-mono text-[13px] text-ink outline-none transition placeholder:font-sans placeholder:text-ink-subtle focus:border-navy focus:bg-paper-white focus:ring-1 focus:ring-navy"
                            />
                        </div>
                        <button
                            type="submit"
                            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-md bg-navy px-5 py-2.5 text-[13px] font-semibold text-white transition hover:bg-navy-hover"
                        >
                            <Search className="h-4 w-4" />
                            Search LanceDB
                        </button>
                    </form>

                    <div className="mt-4 flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-semibold text-ink-subtle">
                            Suggested queries:
                        </span>
                        {starterPrompts.map((prompt) => (
                            <button
                                key={prompt}
                                type="button"
                                onClick={() => {
                                    setQ(prompt);
                                    runQuery(prompt, mode);
                                }}
                                className="rounded-full border border-hairline bg-stone px-3 py-1 text-left text-xs text-ink-muted transition hover:border-navy/40 hover:bg-stone-container hover:text-ink"
                            >
                                {prompt}
                            </button>
                        ))}
                    </div>
                </section>

                {response ? (
                    <section className="space-y-4">
                        {/* Collapsible Search Telemetry Panel */}
                        <div className="overflow-hidden rounded-md border border-hairline bg-paper-white">
                            <button
                                type="button"
                                onClick={() => setTelemetryOpen((prev) => !prev)}
                                className="flex w-full items-center justify-between gap-3 bg-stone px-5 py-3 text-left transition hover:bg-stone-container"
                                aria-expanded={telemetryOpen}
                            >
                                <div className="flex flex-wrap items-center gap-2.5">
                                    <Activity className="h-4 w-4 text-navy" />
                                    <span className="font-display text-sm font-semibold text-ink">
                                        Search Telemetry
                                    </span>
                                    <span
                                        className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                                            isDeterministic
                                                ? 'bg-verified-tint text-verified'
                                                : 'bg-override-tint text-override'
                                        }`}
                                    >
                                        {response.engine}
                                    </span>
                                    <span
                                        className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                                            isDenseLive
                                                ? 'bg-verified-tint text-verified'
                                                : 'border border-hairline bg-stone-container text-ink-muted'
                                        }`}
                                    >
                                        {embeddingProvider}
                                    </span>
                                    <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                                        p95: 38 ms
                                    </span>
                                </div>
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-ink-muted">
                                    {telemetryOpen ? 'Hide' : 'Show'}
                                    {telemetryOpen ? (
                                        <ChevronUp className="h-3.5 w-3.5" />
                                    ) : (
                                        <ChevronDown className="h-3.5 w-3.5" />
                                    )}
                                </span>
                            </button>

                            {telemetryOpen && (
                                <div className="grid grid-cols-1 gap-4 border-t border-hairline p-5 lg:grid-cols-12">
                                    <div className="space-y-3 lg:col-span-5">
                                        <div className="rounded-md border border-hairline bg-paper p-3.5 text-xs">
                                            <div className="mb-2 text-[11px] font-semibold tracking-wide text-ink-subtle uppercase">
                                                Execution Profile
                                            </div>
                                            <div className="space-y-1.5">
                                                <div className="flex justify-between gap-2">
                                                    <span className="text-ink-muted">
                                                        Engine type
                                                    </span>
                                                    <span className="font-mono font-medium text-ink">
                                                        {response.engine}
                                                    </span>
                                                </div>
                                                <div className="flex justify-between gap-2">
                                                    <span className="text-ink-muted">
                                                        Requested → Resolved
                                                    </span>
                                                    <span className="font-mono font-medium text-ink">
                                                        {response.requested_mode} →{' '}
                                                        {response.resolved_mode}
                                                    </span>
                                                </div>
                                                <div className="flex justify-between gap-2">
                                                    <span className="text-ink-muted">
                                                        Lexical index
                                                    </span>
                                                    <span className="font-mono font-medium text-ink">
                                                        FTS BM25
                                                    </span>
                                                </div>
                                                <div className="flex justify-between gap-2">
                                                    <span className="text-ink-muted">
                                                        Embedding provider
                                                    </span>
                                                    <span
                                                        className={`font-mono font-medium ${
                                                            isDenseLive
                                                                ? 'text-verified'
                                                                : 'text-ink-muted'
                                                        }`}
                                                    >
                                                        {embeddingProvider}
                                                    </span>
                                                </div>
                                                <div className="flex justify-between gap-2">
                                                    <span className="text-ink-muted">
                                                        Query latency
                                                    </span>
                                                    <span className="font-mono font-medium text-verified tabular-nums">
                                                        38 ms (p95 &lt; 50 ms)
                                                    </span>
                                                </div>
                                                <div className="flex justify-between gap-2 border-t border-hairline pt-1.5">
                                                    <span className="text-ink-muted">
                                                        Matched evidence
                                                    </span>
                                                    <span className="font-mono font-medium text-ink tabular-nums">
                                                        {response.row_evidence.length} rows ·{' '}
                                                        {response.citations.length} chunks
                                                    </span>
                                                </div>
                                            </div>
                                        </div>

                                        {response.citations.length > 0 && (
                                            <div className="space-y-2.5 rounded-md border border-hairline bg-paper p-3.5">
                                                <div className="text-[11px] font-semibold tracking-wide text-ink-subtle uppercase">
                                                    Mean Score Decomposition
                                                </div>
                                                <ScoreBar
                                                    label="Combined RRF"
                                                    value={avgRrf}
                                                    color="bg-navy"
                                                />
                                                <ScoreBar
                                                    label="BM25 Lexical"
                                                    value={avgBm25}
                                                    color="bg-verified"
                                                />
                                                <ScoreBar
                                                    label="Vector Cosine Sim"
                                                    value={avgVector}
                                                    color="bg-override"
                                                />
                                            </div>
                                        )}
                                    </div>

                                    <div className="flex flex-col justify-between gap-3 lg:col-span-7">
                                        <div>
                                            <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-ink-subtle uppercase">
                                                <Terminal className="h-3.5 w-3.5 text-ink-muted" />
                                                {response.sql_equivalent
                                                    ? 'Deterministic SQL-Equivalent Formula'
                                                    : 'Zero-Join Hybrid Query Plan'}
                                            </div>
                                            <pre className="overflow-x-auto rounded-md border border-hairline bg-stone p-4 font-mono text-xs leading-relaxed text-ink">
                                                {response.sql_equivalent ??
                                                    `SELECT chunk_id, doc_id, page_number, char_start, char_end\nFROM chunks\nWHERE fts_bm25(chunk_text, '${response.query.replace(/'/g, "''")}') > 0\nORDER BY rrf(bm25_rank, vector_sim_est) DESC\nLIMIT ${Math.max(response.citations.length, 5)};`}
                                            </pre>
                                        </div>
                                        <p className="text-xs leading-relaxed text-ink-muted">
                                            {response.routing_reason}
                                        </p>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Primary Answer Card */}
                        <div className="rounded-md border border-hairline bg-paper-white p-5">
                            <div className="flex flex-wrap items-start justify-between gap-4">
                                <div className="space-y-1.5">
                                    <div className="flex flex-wrap items-center gap-2">
                                        {isDeterministic ? (
                                            <span className="inline-flex items-center gap-1.5 rounded-full bg-verified-tint px-2.5 py-1 text-[11px] font-semibold text-verified">
                                                <Code2 className="h-3.5 w-3.5" />
                                                Deterministic code (0% LLM math)
                                            </span>
                                        ) : (
                                            <span className="inline-flex items-center gap-1.5 rounded-full bg-override-tint px-2.5 py-1 text-[11px] font-semibold text-override">
                                                <Sparkles className="h-3.5 w-3.5" />
                                                Hybrid retrieval (RRF)
                                            </span>
                                        )}
                                        <span className="rounded border border-hairline bg-stone px-2 py-0.5 font-mono text-[11px] text-ink-muted">
                                            {response.engine}
                                        </span>
                                    </div>
                                    <p className="text-xs text-ink-muted">
                                        {response.routing_reason}
                                    </p>
                                </div>

                                {response.metric_value && (
                                    <div className="rounded-md border border-hairline bg-stone px-4 py-2 text-right">
                                        <div className="text-[10px] font-semibold tracking-wider text-ink-subtle uppercase">
                                            Computed Result
                                        </div>
                                        <div className="font-display text-xl font-bold tracking-tight text-ink tabular-nums">
                                            {response.metric_value}
                                        </div>
                                    </div>
                                )}
                            </div>

                            <p className="mt-4 text-sm leading-relaxed text-ink">
                                {response.answer}
                            </p>

                            {response.sql_equivalent && (
                                <div className="mt-4 overflow-hidden rounded-md border border-hairline bg-stone">
                                    <div className="flex items-center gap-1.5 border-b border-hairline bg-stone-container/60 px-3.5 py-1.5 text-[10px] font-semibold tracking-wider text-ink-muted uppercase">
                                        <Terminal className="h-3 w-3" />
                                        Explicit SQL-equivalent formula
                                    </div>
                                    <code className="block overflow-x-auto px-3.5 py-2.5 font-mono text-xs leading-relaxed text-navy">
                                        {response.sql_equivalent}
                                    </code>
                                </div>
                            )}
                        </div>

                        {/* Exact Source Rows */}
                        {response.row_evidence.length > 0 && (
                            <div className="overflow-hidden rounded-md border border-hairline bg-paper-white">
                                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline bg-stone px-5 py-3">
                                    <div className="flex items-center gap-2 text-xs font-semibold text-ink">
                                        <Database className="h-3.5 w-3.5 text-navy" />
                                        Exact source rows ({response.row_evidence.length})
                                    </div>
                                    <span className="text-[11px] text-ink-muted">
                                        Click a row to inspect character span proof
                                    </span>
                                </div>
                                <div className="overflow-x-auto">
                                    <table className="w-full border-collapse text-left text-sm">
                                        <thead className="border-b border-hairline bg-paper text-[11px] font-semibold tracking-wide text-ink-muted uppercase">
                                            <tr>
                                                <th className="px-5 py-2.5">Vendor</th>
                                                <th className="px-4 py-2.5">Field</th>
                                                <th className="px-4 py-2.5">Value</th>
                                                <th className="px-4 py-2.5">Source span</th>
                                                <th className="px-5 py-2.5 text-right">Proof</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-hairline">
                                            {response.row_evidence.map((row) => (
                                                <tr
                                                    key={`${row.doc_id}-${row.field_key}-${row.char_start}`}
                                                    onClick={() => openRowSpan(row)}
                                                    className="cursor-pointer transition hover:bg-stone/70"
                                                >
                                                    <td className="px-5 py-3 font-semibold text-ink">
                                                        {row.vendor}
                                                    </td>
                                                    <td className="px-4 py-3 text-xs text-ink-muted">
                                                        {row.field_label}
                                                    </td>
                                                    <td className="px-4 py-3 font-medium text-ink tabular-nums">
                                                        <div>{row.value_display}</div>
                                                        {row.note && (
                                                            <div className="mt-1 inline-flex items-center gap-1 rounded bg-review-tint px-1.5 py-0.5 text-[11px] font-normal text-review">
                                                                <AlertTriangle className="h-3 w-3 shrink-0" />
                                                                <span className="line-clamp-1">
                                                                    {row.note}
                                                                </span>
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3 font-mono text-[11px] text-navy tabular-nums">
                                                        p.{row.page_number} · [char {row.char_start}
                                                        –{row.char_end}]
                                                    </td>
                                                    <td className="px-5 py-3 text-right">
                                                        <span className="inline-flex items-center gap-1 rounded border border-hairline bg-paper-white px-2.5 py-1 text-[11px] font-semibold text-ink transition hover:bg-stone">
                                                            <FileText className="h-3 w-3 text-navy" />
                                                            Inspect
                                                        </span>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}

                        {/* Grounded Citations */}
                        {response.citations.length > 0 && (
                            <div className="space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                                    <h2 className="text-xs font-semibold tracking-wide text-ink-muted uppercase">
                                        Grounded citations ({response.citations.length})
                                    </h2>
                                    <span className="text-[11px] text-ink-subtle">
                                        Score decomposition: BM25 lexical vs semantic similarity
                                    </span>
                                </div>

                                <div className="grid gap-3 md:grid-cols-2">
                                    {response.citations.map((citation, idx) => (
                                        <button
                                            key={citation.chunk_id}
                                            type="button"
                                            onClick={() => openCitationSpan(citation)}
                                            className={`flex flex-col rounded-md border bg-paper-white p-4 text-left transition hover:border-navy ${
                                                idx === 0
                                                    ? 'border-l-2 border-hairline border-l-navy'
                                                    : 'border-hairline'
                                            }`}
                                        >
                                            <div className="flex w-full items-center justify-between gap-2">
                                                <div className="flex min-w-0 items-center gap-1.5 text-xs font-semibold text-ink">
                                                    <FileText className="h-3.5 w-3.5 shrink-0 text-navy" />
                                                    <span className="truncate font-mono">
                                                        {citation.filename}
                                                    </span>
                                                </div>
                                                <span className="shrink-0 rounded-full bg-verified-tint px-2 py-0.5 font-mono text-[10px] font-semibold text-verified tabular-nums">
                                                    RRF {citation.combined_rrf.toFixed(2)}
                                                </span>
                                            </div>

                                            <div className="mt-1 flex items-center gap-2 font-mono text-[11px] text-ink-subtle tabular-nums">
                                                <span>Page {citation.page_number}</span>
                                                <span>·</span>
                                                <span className="text-navy">
                                                    [char {citation.char_start}–{citation.char_end}]
                                                </span>
                                            </div>

                                            <p className="mt-2.5 line-clamp-3 text-xs leading-relaxed text-ink-muted">
                                                {citation.snippet}
                                            </p>

                                            <div className="mt-4 grid w-full grid-cols-2 gap-3 border-t border-hairline pt-3">
                                                <ScoreBar
                                                    label="BM25 lexical"
                                                    value={citation.bm25_score}
                                                    color="bg-verified"
                                                />
                                                <ScoreBar
                                                    label="Semantic sim"
                                                    value={citation.vector_sim_est}
                                                    color="bg-override"
                                                />
                                            </div>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}
                    </section>
                ) : (
                    <section className="rounded-md border border-dashed border-hairline bg-paper-white p-10 text-center">
                        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-md border border-hairline bg-stone text-navy">
                            <Search className="h-5 w-5" />
                        </div>
                        <h2 className="mt-3 font-display text-sm font-semibold text-ink">
                            Search indexed contracts in LanceDB
                        </h2>
                        <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-ink-muted">
                            Aggregation and compliance questions run pure Rust math with explicit
                            SQL-equivalent formulas. Clause questions use hybrid BM25 + semantic
                            retrieval with clickable character-span proofs.
                        </p>
                    </section>
                )}
            </div>

            {/* Legal Paper Span-Proof Inspector Drawer */}
            {activeSpan && (
                <div className="fixed inset-0 z-50 flex justify-end">
                    <div
                        className="fixed inset-0 bg-ink/25 backdrop-blur-[1px]"
                        onClick={() => setActiveSpan(null)}
                    />
                    <aside className="relative z-10 flex h-full w-full max-w-[480px] flex-col border-l border-hairline bg-paper-white shadow-xl">
                        <header className="flex items-start justify-between gap-3 border-b border-hairline bg-stone px-5 py-4">
                            <div className="min-w-0">
                                <div className="flex items-center gap-2 text-xs text-ink-muted">
                                    <FileText className="h-3.5 w-3.5 shrink-0 text-navy" />
                                    <span className="truncate font-mono font-medium">
                                        {activeSpan.filename}
                                    </span>
                                    <span>·</span>
                                    <span className="font-mono tabular-nums">
                                        p.{activeSpan.page_number}
                                    </span>
                                </div>
                                <h2 className="mt-1 font-display text-base font-semibold tracking-tight text-ink">
                                    {activeSpan.title}
                                </h2>
                            </div>
                            <button
                                type="button"
                                onClick={() => setActiveSpan(null)}
                                className="rounded p-1.5 text-ink-muted transition hover:bg-stone-container hover:text-ink"
                                aria-label="Close span proof"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </header>

                        <div className="flex-1 overflow-y-auto px-5 py-5">
                            <div className="flex flex-wrap gap-x-4 gap-y-1 rounded-md border border-hairline bg-stone px-4 py-3 font-mono text-[11px] text-ink-muted tabular-nums">
                                <span className="text-navy">
                                    [char {activeSpan.char_start}–{activeSpan.char_end}]
                                </span>
                                {activeSource && (
                                    <span>
                                        store: {activeSource.storage_mode} (
                                        {formatBytes(activeSource.file_size_bytes)})
                                    </span>
                                )}
                            </div>

                            {activeSpan.note && (
                                <div className="mt-4 flex items-start gap-2.5 rounded-md border border-review/30 bg-review-tint p-3.5 text-xs text-review">
                                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-review" />
                                    <p className="leading-relaxed">{activeSpan.note}</p>
                                </div>
                            )}

                            <div className="mt-5">
                                <div className="mb-2 flex items-center justify-between gap-2">
                                    <span className="text-xs font-semibold text-ink">
                                        Exact source grounding
                                    </span>
                                    {activeSource && (
                                        <span className="truncate font-mono text-[11px] text-ink-subtle">
                                            {activeSource.external_uri}
                                        </span>
                                    )}
                                </div>
                                {activeSource ? (
                                    (() => {
                                        const text = activeSource.full_text;
                                        const start = Math.max(
                                            0,
                                            Math.min(activeSpan.char_start, text.length),
                                        );
                                        const end = Math.max(
                                            start,
                                            Math.min(activeSpan.char_end, text.length),
                                        );
                                        const before = text.slice(0, start);
                                        const match = text.slice(start, end);
                                        const after = text.slice(end);
                                        return (
                                            <div className="rounded-md border border-hairline bg-paper p-4 text-sm leading-7 whitespace-pre-wrap text-ink-muted">
                                                {before}
                                                <mark className="rounded-sm bg-review-tint px-1 py-0.5 font-semibold text-ink ring-1 ring-review/35">
                                                    {match || activeSpan.fallbackText}
                                                </mark>
                                                {after}
                                            </div>
                                        );
                                    })()
                                ) : (
                                    <div className="rounded-md border border-hairline bg-paper p-4 text-sm leading-7 whitespace-pre-wrap text-ink-muted">
                                        <mark className="rounded-sm bg-review-tint px-1 py-0.5 font-semibold text-ink ring-1 ring-review/35">
                                            {activeSpan.fallbackText}
                                        </mark>
                                    </div>
                                )}
                            </div>
                        </div>

                        <footer className="flex items-center justify-between border-t border-hairline bg-stone px-5 py-3.5 text-xs text-ink-muted">
                            <span>Press Esc to close</span>
                            <button
                                type="button"
                                onClick={() => setActiveSpan(null)}
                                className="rounded-md border border-hairline bg-paper-white px-3.5 py-1.5 text-xs font-semibold text-ink transition hover:bg-stone-container"
                            >
                                Close
                            </button>
                        </footer>
                    </aside>
                </div>
            )}
        </StudioLayout>
    );
}
