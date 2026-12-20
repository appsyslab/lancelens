import { Head, router } from '@inertiajs/react';
import {
    AlertCircle,
    CheckCircle2,
    Cloud,
    Loader2,
    Lock,
    Save,
    Server,
    ShieldCheck,
    Sparkles,
} from 'lucide-react';
import { useState } from 'react';
import { StudioLayout } from '../../layouts/StudioLayout';
import type { WorkspaceSettings } from '../../types/lancelens';

interface Props {
    settings: WorkspaceSettings;
}

interface LandmarkTestResult {
    ok: boolean;
    configured: boolean;
    endpoint: string;
    latency_ms: number;
    fields_found: number;
    error: string | null;
}

export default function SettingsShow({ settings }: Props) {
    const [extractionMode, setExtractionMode] = useState(settings.extraction_mode);
    const [embeddingProvider, setEmbeddingProvider] = useState(settings.embedding_provider);
    const [synthesisProvider, setSynthesisProvider] = useState(settings.synthesis_provider);
    const [confidenceThreshold, setConfidenceThreshold] = useState(settings.confidence_threshold);
    const [landbaseKey, setLandbaseKey] = useState('');
    const [saving, setSaving] = useState(false);
    const [testingKey, setTestingKey] = useState(false);
    const [testResult, setTestResult] = useState<LandmarkTestResult | null>(null);

    const testLandbaseKey = async () => {
        setTestingKey(true);
        setTestResult(null);
        try {
            const res = await fetch('/api/v1/landmark/test', {
                method: 'POST',
                headers: { Accept: 'application/json' },
            });
            const data = (await res.json()) as LandmarkTestResult;
            setTestResult(data);
        } catch (err) {
            setTestResult({
                ok: false,
                configured: settings.landbase_configured,
                endpoint: '',
                latency_ms: 0,
                fields_found: 0,
                error: err instanceof Error ? err.message : 'Request failed',
            });
        } finally {
            setTestingKey(false);
        }
    };

    const save = (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        router.post(
            '/settings',
            {
                extraction_mode: extractionMode,
                embedding_provider: embeddingProvider,
                synthesis_provider: synthesisProvider,
                confidence_threshold: Number(confidenceThreshold),
                landbase_api_key: landbaseKey || undefined,
            },
            {
                onFinish: () => {
                    setSaving(false);
                    setLandbaseKey('');
                },
            },
        );
    };

    const isLocal =
        extractionMode !== 'level2_landmark' &&
        embeddingProvider.startsWith('local') &&
        synthesisProvider.startsWith('local');

    const selectLocalPreset = () => {
        setExtractionMode('level1_deterministic');
        setEmbeddingProvider('local_ollama');
        setSynthesisProvider('local_ollama');
    };

    const selectByokPreset = () => {
        setExtractionMode('level2_landmark');
    };

    return (
        <StudioLayout
            title="Models, Keys & Privacy"
            subtitle="Choose Local AI or BYOK per capability · Deterministic logic never calls an LLM"
        >
            <Head title="Models & Keys — LanceLens" />

            <form onSubmit={save} className="max-w-4xl space-y-6">
                <div
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-md border px-4 py-3.5 ${
                        isLocal
                            ? 'border-verified/25 bg-verified-tint text-verified'
                            : 'border-override/25 bg-override-tint text-override'
                    }`}
                >
                    <div className="flex items-center gap-2.5 text-xs font-semibold">
                        {isLocal ? (
                            <ShieldCheck className="h-4 w-4 shrink-0" />
                        ) : (
                            <Lock className="h-4 w-4 shrink-0" />
                        )}
                        <span>
                            {isLocal
                                ? '100% Local Privacy Mode — documents never leave your machine.'
                                : 'External BYOK Mode — selected models call your configured API keys.'}
                        </span>
                    </div>
                    <span
                        className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-medium ${
                            isLocal
                                ? 'border-verified/25 bg-paper-white text-verified'
                                : 'border-override/25 bg-paper-white text-override'
                        }`}
                    >
                        {isLocal ? 'local_only' : 'external_byok'}
                    </span>
                </div>

                <section className="space-y-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h2 className="font-display text-base font-semibold text-ink">
                            Choose extraction &amp; embedding engine
                        </h2>
                        <span className="text-xs text-ink-muted">
                            Level 1 deterministic parsing is always included free
                        </span>
                    </div>

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <button
                            type="button"
                            onClick={selectLocalPreset}
                            aria-pressed={isLocal}
                            className={`flex h-full flex-col justify-between gap-5 rounded-md bg-paper-white p-5 text-left transition ${
                                isLocal
                                    ? 'border-2 border-navy'
                                    : 'border border-hairline hover:border-navy/50'
                            }`}
                        >
                            <div className="space-y-2.5">
                                <div className="flex items-start justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        <Server
                                            className={`h-4 w-4 shrink-0 ${
                                                isLocal ? 'text-navy' : 'text-ink-muted'
                                            }`}
                                        />
                                        <span className="font-display text-sm font-semibold text-ink">
                                            100% Local AI (Ollama + ONNX)
                                        </span>
                                    </div>
                                    <span
                                        className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                                            isLocal
                                                ? 'bg-navy text-white'
                                                : 'bg-verified-tint text-verified'
                                        }`}
                                    >
                                        {isLocal ? 'Selected' : '$0.00 / doc'}
                                    </span>
                                </div>
                                <p className="text-xs leading-relaxed text-ink-muted">
                                    Zero bytes leave your machine. Runs Level 1 deterministic
                                    parser, local ONNX embeddings, and Ollama synthesis.
                                </p>
                            </div>
                            <div className="space-y-1.5 border-t border-hairline pt-3 text-xs">
                                <div className="flex items-center justify-between">
                                    <span className="text-ink-muted">Extraction</span>
                                    <span className="font-mono text-[11px] font-medium text-ink">
                                        Level 1 (Offline Rust)
                                    </span>
                                </div>
                                <div className="flex items-center justify-between">
                                    <span className="text-ink-muted">Embeddings</span>
                                    <span className="font-mono text-[11px] font-medium text-ink">
                                        local_ollama / ONNX
                                    </span>
                                </div>
                            </div>
                        </button>

                        <button
                            type="button"
                            onClick={selectByokPreset}
                            aria-pressed={!isLocal}
                            className={`flex h-full flex-col justify-between gap-5 rounded-md bg-paper-white p-5 text-left transition ${
                                !isLocal
                                    ? 'border-2 border-navy'
                                    : 'border border-hairline hover:border-navy/50'
                            }`}
                        >
                            <div className="space-y-2.5">
                                <div className="flex items-start justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        <Sparkles
                                            className={`h-4 w-4 shrink-0 ${
                                                !isLocal ? 'text-navy' : 'text-ink-muted'
                                            }`}
                                        />
                                        <span className="font-display text-sm font-semibold text-ink">
                                            Landbase Landmark-1 + BYOK
                                        </span>
                                    </div>
                                    <span
                                        className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                                            !isLocal
                                                ? 'bg-navy text-white'
                                                : 'bg-stone text-ink-muted border border-hairline'
                                        }`}
                                    >
                                        {!isLocal ? 'Selected' : '~$0.042/M'}
                                    </span>
                                </div>
                                <p className="text-xs leading-relaxed text-ink-muted">
                                    System One structured extraction with exact character spans and
                                    confidence scores (~$0.042/M input tokens). Pair with Local ONNX
                                    or BYOK synthesis.
                                </p>
                            </div>
                            <div className="space-y-1.5 border-t border-hairline pt-3 text-xs">
                                <div className="flex items-center justify-between">
                                    <span className="text-ink-muted">Extraction</span>
                                    <span className="font-mono text-[11px] font-medium text-navy">
                                        landmark-1 (System One)
                                    </span>
                                </div>
                                <div className="flex items-center justify-between">
                                    <span className="text-ink-muted">Output tokens</span>
                                    <span className="font-mono text-[11px] font-medium text-verified tabular-nums">
                                        $0.000 (span-only)
                                    </span>
                                </div>
                            </div>
                        </button>
                    </div>
                </section>

                <section className="space-y-5 rounded-md border border-hairline bg-paper-white p-6">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-3.5">
                        <h3 className="font-display text-sm font-semibold text-ink">
                            BYOK credentials &amp; provider configuration
                        </h3>
                        {settings.landbase_configured ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-verified-tint px-2.5 py-0.5 text-[11px] font-semibold text-verified">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Landbase key configured
                            </span>
                        ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-review-tint px-2.5 py-0.5 text-[11px] font-semibold text-review">
                                No Landbase key set
                            </span>
                        )}
                    </div>

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <label className="flex flex-col gap-1.5">
                            <span className="text-xs font-semibold text-ink">
                                Document parsing &amp; extraction tier
                            </span>
                            <select
                                value={extractionMode}
                                onChange={(e) => setExtractionMode(e.target.value)}
                                className="w-full rounded border border-hairline bg-paper-white px-3 py-2 text-xs text-ink outline-none transition focus:border-navy focus:ring-1 focus:ring-navy"
                            >
                                <option value="level1_deterministic">
                                    Level 1 — Built-in Deterministic Parser (Offline, Free)
                                </option>
                                <option value="level2_landmark_ready">
                                    Level 1 + Preview Level 2 (Local Default)
                                </option>
                                <option value="level2_landmark">
                                    Level 2 — Landbase Landmark-1 (System One BYOK)
                                </option>
                            </select>
                        </label>

                        <div className="flex flex-col gap-1.5">
                            <div className="flex items-center justify-between gap-2">
                                <label
                                    htmlFor="landbase-api-key"
                                    className="flex items-center gap-1.5 text-xs font-semibold text-ink"
                                >
                                    <Sparkles className="h-3.5 w-3.5 text-navy" />
                                    Landbase API key (Landmark-1)
                                </label>
                                <button
                                    type="button"
                                    onClick={testLandbaseKey}
                                    disabled={testingKey}
                                    className="inline-flex items-center gap-1 rounded border border-hairline bg-stone px-2 py-0.5 text-[11px] font-semibold text-ink transition hover:border-navy hover:text-navy disabled:opacity-50"
                                >
                                    {testingKey && <Loader2 className="h-3 w-3 animate-spin" />}
                                    {testingKey ? 'Testing...' : 'Test Landbase Key'}
                                </button>
                            </div>
                            <input
                                id="landbase-api-key"
                                type="password"
                                value={landbaseKey}
                                onChange={(e) => setLandbaseKey(e.target.value)}
                                placeholder={
                                    settings.landbase_configured
                                        ? 'Configured •••••••••••• (enter to rotate)'
                                        : 'lb_live_...'
                                }
                                className="w-full rounded border border-hairline bg-paper px-3 py-2 font-mono text-xs text-ink outline-none transition placeholder:text-ink-subtle focus:border-navy focus:bg-paper-white focus:ring-1 focus:ring-navy"
                            />
                            {testResult && (
                                <div
                                    className={`inline-flex flex-wrap items-center gap-1.5 rounded border px-2.5 py-1 text-[11px] font-medium ${
                                        testResult.ok
                                            ? 'border-verified/25 bg-verified-tint text-verified'
                                            : 'border-conflict/25 bg-conflict-tint text-conflict'
                                    }`}
                                >
                                    {testResult.ok ? (
                                        <>
                                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                            <span>
                                                Verified ({testResult.latency_ms}ms ·{' '}
                                                {testResult.fields_found} fields found)
                                            </span>
                                        </>
                                    ) : (
                                        <>
                                            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                                            <span>
                                                {testResult.error ?? 'Key test failed'}
                                                {testResult.latency_ms > 0
                                                    ? ` (${testResult.latency_ms}ms)`
                                                    : ''}
                                            </span>
                                        </>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <label className="flex flex-col gap-1.5">
                            <span className="text-xs font-semibold text-ink">
                                Embeddings provider
                            </span>
                            <select
                                value={embeddingProvider}
                                onChange={(e) => setEmbeddingProvider(e.target.value)}
                                className="w-full rounded border border-hairline bg-paper-white px-3 py-2 text-xs text-ink outline-none transition focus:border-navy focus:ring-1 focus:ring-navy"
                            >
                                <option value="local_ollama">Local (Ollama / ONNX)</option>
                                <option value="openai">BYOK: OpenAI</option>
                                <option value="voyage">BYOK: Voyage AI</option>
                            </select>
                        </label>

                        <label className="flex flex-col gap-1.5">
                            <span className="text-xs font-semibold text-ink">
                                Analyst synthesis provider
                            </span>
                            <select
                                value={synthesisProvider}
                                onChange={(e) => setSynthesisProvider(e.target.value)}
                                className="w-full rounded border border-hairline bg-paper-white px-3 py-2 text-xs text-ink outline-none transition focus:border-navy focus:ring-1 focus:ring-navy"
                            >
                                <option value="local_ollama">Local (Ollama)</option>
                                <option value="anthropic">BYOK: Anthropic</option>
                                <option value="openai">BYOK: OpenAI</option>
                                <option value="gemini">BYOK: Gemini</option>
                            </select>
                        </label>
                    </div>

                    <div className="border-t border-hairline pt-4">
                        <div className="flex items-center justify-between text-xs">
                            <label
                                htmlFor="confidence-threshold"
                                className="font-semibold text-ink"
                            >
                                Review queue confidence threshold
                            </label>
                            <span className="rounded border border-hairline bg-stone px-2 py-0.5 font-mono text-xs font-semibold text-navy tabular-nums">
                                ≥ {confidenceThreshold.toFixed(2)} (
                                {Math.round(confidenceThreshold * 100)}%)
                            </span>
                        </div>
                        <input
                            id="confidence-threshold"
                            type="range"
                            min={0.5}
                            max={0.99}
                            step={0.01}
                            value={confidenceThreshold}
                            onChange={(e) => setConfidenceThreshold(Number(e.target.value))}
                            className="mt-2.5 w-full accent-navy"
                        />
                        <p className="mt-1.5 text-[11px] text-ink-muted">
                            Deterministic rule: extracted fields below this confidence score route
                            automatically to the Analyst Review Queue.
                        </p>
                    </div>

                    <div className="border-t border-hairline pt-4">
                        <div className="flex items-center gap-2 text-xs font-semibold text-ink">
                            <Cloud className="h-3.5 w-3.5 text-navy" />
                            Google Drive OAuth Readiness
                        </div>
                        <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
                            Currently running the deterministic Changes API delta simulator. Set
                            these environment variables to graduate to live Google Drive OAuth sync:
                        </p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                            {[
                                'GOOGLE_CLIENT_ID',
                                'GOOGLE_CLIENT_SECRET',
                                'GOOGLE_REFRESH_TOKEN',
                            ].map((envVar) => (
                                <span
                                    key={envVar}
                                    className="rounded border border-hairline bg-stone px-2 py-0.5 font-mono text-[10px] font-medium text-ink"
                                >
                                    {envVar}
                                </span>
                            ))}
                        </div>
                    </div>
                </section>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-4">
                    <span className="text-xs text-ink-subtle">
                        API keys are stored locally and never logged or sent to third-party
                        telemetry.
                    </span>
                    <button
                        type="submit"
                        disabled={saving}
                        className="inline-flex items-center gap-2 rounded bg-navy px-5 py-2 text-xs font-semibold text-white transition hover:bg-navy-hover disabled:opacity-50"
                    >
                        <Save className="h-3.5 w-3.5" />
                        {saving ? 'Saving...' : 'Save settings'}
                    </button>
                </div>
            </form>
        </StudioLayout>
    );
}
