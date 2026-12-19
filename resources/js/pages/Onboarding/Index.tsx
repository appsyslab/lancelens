import { Head, Link } from '@inertiajs/react';
import {
    ArrowLeft,
    ArrowRight,
    Braces,
    CheckCircle2,
    Cpu,
    FileSearch,
    Files,
    Lock,
    Play,
    Server,
    Sparkles,
    Table2,
    UploadCloud,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { type OnboardingStep, WalkthroughLayout } from '../../layouts/WalkthroughLayout';
import type { WorkspaceSettings } from '../../types/lancelens';

interface SchemaFieldSpec {
    key: string;
    label: string;
    data_type: string;
    prompt: string;
    required: boolean;
}

interface SchemaTemplate {
    id: string;
    name: string;
    description: string;
    category: string;
    is_custom: boolean;
    fields: SchemaFieldSpec[];
}

interface OnboardingProps {
    templates: SchemaTemplate[];
    settings: WorkspaceSettings;
    docCount: number;
    totalChars: number;
    estimatedCost: number;
}

type EngineMode = 'local_only' | 'external_byok';
type WorkflowMode = 'template' | 'single_doc';

function formatUsd(value: number): string {
    if (value === 0) return '$0.000';
    if (value < 0.001) return `$${value.toFixed(6)}`;
    if (value < 0.01) return `$${value.toFixed(4)}`;
    return `$${value.toFixed(3)}`;
}

export default function OnboardingIndex({ templates, settings, docCount, totalChars, estimatedCost }: OnboardingProps) {
    const [step, setStep] = useState<OnboardingStep>(1);
    const [workspaceName, setWorkspaceName] = useState('Acme Legal & Procurement');
    const [collectionName, setCollectionName] = useState('Vendor Contracts 2026');
    const [engineMode, setEngineMode] = useState<EngineMode>(
        settings.extraction_mode === 'level2_landmark' || settings.privacy_mode === 'external_byok'
            ? 'external_byok'
            : 'local_only',
    );
    const [workflowMode, setWorkflowMode] = useState<WorkflowMode>('template');
    const [selectedTemplateId, setSelectedTemplateId] = useState<string>(templates[0]?.id ?? 'saas_contract');

    const selectedTemplate = useMemo(
        () => templates.find((t) => t.id === selectedTemplateId) ?? templates[0],
        [templates, selectedTemplateId],
    );

    const estimatedTokens = useMemo(() => {
        if (totalChars <= 0) return 0;
        return Math.ceil(totalChars / 4);
    }, [totalChars]);

    const projectedExtractionCost = engineMode === 'local_only' ? 0 : estimatedCost;

    const footerLabel = step === 1 ? 'Engine' : step === 2 ? 'Collection' : 'Template';
    const footerValue =
        step === 1
            ? engineMode === 'local_only'
                ? 'Local AI'
                : 'Landmark-1'
            : step === 2
              ? collectionName || 'Default'
              : (selectedTemplate?.name ?? 'SaaS Contract');

    return (
        <>
            <Head title="Onboarding Walkthrough — LanceLens" />

            <WalkthroughLayout
                activeStep={step}
                onSelectStep={setStep}
                workspaceName={workspaceName || 'New Tenant Walkthrough'}
                privacyMode={engineMode}
                footerLabel={footerLabel}
                footerValue={footerValue}
            >
                {/* Step 1: AI Engine Setup */}
                {step === 1 && (
                    <div className="flex max-w-4xl flex-col gap-8">
                        <div className="flex flex-col gap-2">
                            <h1 className="font-display text-[32px] leading-[40px] font-bold tracking-[-0.5px] text-ink">
                                Set up your workspace and AI engine
                            </h1>
                            <p className="max-w-prose text-[15px] leading-[22px] text-ink-muted">
                                Decide where semantic extraction and embeddings run. Level 1 deterministic parsing
                                always stays local in Rust, and you can switch between Local AI and BYOK keys anytime.
                            </p>
                        </div>

                        {/* Tenant Identity */}
                        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
                            <label className="flex flex-col gap-1.5">
                                <span className="text-[13px] font-semibold text-ink">Tenant workspace name</span>
                                <input
                                    type="text"
                                    value={workspaceName}
                                    onChange={(e) => setWorkspaceName(e.target.value)}
                                    className="w-full rounded border border-hairline bg-paper-white px-3 py-2 text-sm text-ink focus:border-navy focus:ring-1 focus:ring-navy focus:outline-none"
                                />
                                <span className="text-xs text-ink-muted">
                                    Isolated namespace in local LanceDB storage.
                                </span>
                            </label>

                            <label className="flex flex-col gap-1.5">
                                <span className="text-[13px] font-semibold text-ink">First collection name</span>
                                <input
                                    type="text"
                                    value={collectionName}
                                    onChange={(e) => setCollectionName(e.target.value)}
                                    className="w-full rounded border border-hairline bg-paper-white px-3 py-2 text-sm text-ink focus:border-navy focus:ring-1 focus:ring-navy focus:outline-none"
                                />
                                <span className="text-xs text-ink-muted">
                                    Maps to sources.lance, extractions.lance, and chunks.lance.
                                </span>
                            </label>
                        </section>

                        {/* AI Engine Choice */}
                        <section className="flex flex-col gap-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <h2 className="font-display text-lg font-semibold text-ink">
                                    Choose extraction &amp; embedding engine
                                </h2>
                                <span className="text-xs text-ink-muted">
                                    Level 1 deterministic parsing is always included free
                                </span>
                            </div>

                            <div className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-2">
                                {/* Option A: 100% Local AI */}
                                <button
                                    type="button"
                                    onClick={() => setEngineMode('local_only')}
                                    aria-pressed={engineMode === 'local_only'}
                                    className={`flex h-full cursor-pointer flex-col justify-between gap-5 rounded-md bg-paper-white p-6 text-left transition-colors duration-100 ${
                                        engineMode === 'local_only'
                                            ? 'border-2 border-navy'
                                            : 'border border-hairline hover:border-navy/50'
                                    }`}
                                >
                                    <div className="flex flex-col gap-3">
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="flex items-center gap-2">
                                                <Server
                                                    className={`h-5 w-5 shrink-0 ${
                                                        engineMode === 'local_only' ? 'text-navy' : 'text-ink-muted'
                                                    }`}
                                                />
                                                <h3 className="font-display text-sm font-semibold text-ink">
                                                    Local AI (100% Private)
                                                </h3>
                                            </div>
                                            {engineMode === 'local_only' ? (
                                                <span className="inline-flex shrink-0 items-center rounded-full bg-navy px-2.5 py-0.5 text-xs font-semibold text-white">
                                                    Selected
                                                </span>
                                            ) : (
                                                <span className="inline-flex shrink-0 items-center rounded-full bg-verified-tint px-2.5 py-0.5 text-xs font-semibold text-verified tabular-nums">
                                                    $0.00 / doc
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-sm leading-5 text-ink-muted">
                                            Zero bytes leave your machine. Runs Level 1 deterministic parsing, local
                                            ONNX embeddings, and Ollama synthesis.
                                        </p>
                                    </div>
                                    <div className="flex flex-col gap-1.5 border-t border-hairline pt-3 text-xs">
                                        <div className="flex items-center justify-between">
                                            <span className="text-ink-muted">Privacy</span>
                                            <span className="font-mono font-medium text-verified">
                                                100% local · air-gap ready
                                            </span>
                                        </div>
                                        <div className="flex items-center justify-between">
                                            <span className="text-ink-muted">Embeddings</span>
                                            <span className="font-mono text-ink">bge-small-en-v1.5 (ONNX)</span>
                                        </div>
                                    </div>
                                </button>

                                {/* Option B: Landbase Landmark-1 BYOK */}
                                <button
                                    type="button"
                                    onClick={() => setEngineMode('external_byok')}
                                    aria-pressed={engineMode === 'external_byok'}
                                    className={`flex h-full cursor-pointer flex-col justify-between gap-5 rounded-md bg-paper-white p-6 text-left transition-colors duration-100 ${
                                        engineMode === 'external_byok'
                                            ? 'border-2 border-navy'
                                            : 'border border-hairline hover:border-navy/50'
                                    }`}
                                >
                                    <div className="flex flex-col gap-3">
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="flex items-center gap-2">
                                                <Cpu
                                                    className={`h-5 w-5 shrink-0 ${
                                                        engineMode === 'external_byok' ? 'text-navy' : 'text-ink-muted'
                                                    }`}
                                                />
                                                <h3 className="font-display text-sm font-semibold text-ink">
                                                    Landbase Landmark-1 (BYOK)
                                                </h3>
                                            </div>
                                            {engineMode === 'external_byok' ? (
                                                <span className="inline-flex shrink-0 items-center rounded-full bg-navy px-2.5 py-0.5 text-xs font-semibold text-white">
                                                    Selected
                                                </span>
                                            ) : (
                                                <span className="inline-flex shrink-0 items-center rounded-full bg-review-tint px-2.5 py-0.5 text-xs font-semibold text-review tabular-nums">
                                                    $0.042/M
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-sm leading-5 text-ink-muted">
                                            System One structured extraction with exact character spans and confidence
                                            scores (~$0.042/M input · $0 output).
                                        </p>
                                    </div>
                                    <div className="flex flex-col gap-1.5 border-t border-hairline pt-3 text-xs">
                                        <div className="flex items-center justify-between">
                                            <span className="text-ink-muted">Extraction</span>
                                            <span className="font-mono font-medium text-navy">
                                                landmark-1 (System One)
                                            </span>
                                        </div>
                                        <div className="flex items-center justify-between">
                                            <span className="text-ink-muted">Embeddings</span>
                                            <span className="font-mono text-ink">Local ONNX (Free)</span>
                                        </div>
                                    </div>
                                </button>
                            </div>
                        </section>

                        {/* Cost & Privacy / Key Status Callout */}
                        <section className="flex flex-col gap-4 rounded-md border border-hairline bg-paper-white p-5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <Lock className="h-4 w-4 text-navy" />
                                    <h3 className="font-display text-sm font-semibold text-ink">
                                        {engineMode === 'local_only'
                                            ? 'Local-only privacy guarantee'
                                            : 'BYOK credentials (encrypted at rest)'}
                                    </h3>
                                </div>
                                {settings.landbase_configured ? (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-verified-tint px-2.5 py-0.5 text-xs font-semibold text-verified">
                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                        Landbase key configured
                                    </span>
                                ) : (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-review-tint px-2.5 py-0.5 text-xs font-semibold text-review">
                                        Preview mode · No key saved
                                    </span>
                                )}
                            </div>
                            <p className="text-xs leading-[18px] text-ink-muted">
                                {engineMode === 'local_only'
                                    ? 'All parsing, embeddings, and synthesis run locally. No document content or extracted metadata is sent to external APIs.'
                                    : 'Landmark-1 bills $0.042 per million input tokens and $0 per output token. Only document text for approved extraction runs leaves your machine using your own API key.'}
                            </p>
                            <div className="flex items-center justify-between border-t border-hairline pt-3">
                                <span className="text-xs text-ink-subtle">
                                    Manage API keys, confidence thresholds, and Ollama endpoints in Settings.
                                </span>
                                <Link
                                    href="/settings"
                                    className="inline-flex shrink-0 items-center gap-1 rounded border border-hairline bg-paper px-3 py-1.5 text-xs font-semibold text-ink transition-colors duration-100 hover:border-navy hover:text-navy"
                                >
                                    <span>Configure keys in Settings</span>
                                    <ArrowRight className="h-3.5 w-3.5" />
                                </Link>
                            </div>
                        </section>

                        {/* Footer Action */}
                        <div className="flex items-center justify-between border-t border-hairline pt-4">
                            <span className="text-xs text-ink-muted">Keys are encrypted at rest and never logged.</span>
                            <button
                                type="button"
                                onClick={() => setStep(2)}
                                className="inline-flex cursor-pointer items-center justify-center gap-2 rounded bg-navy px-5 py-2.5 text-[13px] font-semibold text-white transition-colors duration-100 hover:bg-navy-hover"
                            >
                                <span>Save AI Engine &amp; Choose Workflow</span>
                                <ArrowRight className="h-4 w-4" />
                            </button>
                        </div>
                    </div>
                )}

                {/* Step 2: Template or Single Doc */}
                {step === 2 && (
                    <div className="flex flex-col gap-8">
                        <div className="flex flex-col gap-2">
                            <h1 className="font-display text-[32px] leading-[40px] font-bold tracking-[-0.5px] text-ink">
                                Choose a template or inspect a single document
                            </h1>
                            <p className="max-w-prose text-[15px] leading-[22px] text-ink-muted">
                                Your workflow defines the strongly typed columns in{' '}
                                <span className="font-mono text-[13px] font-medium text-ink">extractions.lance</span>{' '}
                                that LanceLens populates with exact character spans.
                            </p>
                        </div>

                        {/* Primary Workflow Cards */}
                        <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
                            <button
                                type="button"
                                onClick={() => setWorkflowMode('template')}
                                aria-pressed={workflowMode === 'template'}
                                className={`flex cursor-pointer flex-col gap-3 rounded-md bg-paper-white p-5 text-left transition-colors duration-100 ${
                                    workflowMode === 'template'
                                        ? 'border-2 border-navy'
                                        : 'border border-hairline hover:border-navy/50'
                                }`}
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        <Sparkles className="h-5 w-5 text-navy" />
                                        <h2 className="font-display text-sm font-semibold text-ink">
                                            Start from a Schema Template
                                        </h2>
                                    </div>
                                    {workflowMode === 'template' && (
                                        <span className="rounded-full bg-navy px-2.5 py-0.5 text-xs font-semibold text-white">
                                            Selected
                                        </span>
                                    )}
                                </div>
                                <p className="text-sm leading-5 text-ink-muted">
                                    Use a curated schema like SaaS Contract, Invoice / PO, or Vendor Security DPA to
                                    extract your entire corpus in one batch.
                                </p>
                            </button>

                            <button
                                type="button"
                                onClick={() => setWorkflowMode('single_doc')}
                                aria-pressed={workflowMode === 'single_doc'}
                                className={`flex cursor-pointer flex-col gap-3 rounded-md bg-paper-white p-5 text-left transition-colors duration-100 ${
                                    workflowMode === 'single_doc'
                                        ? 'border-2 border-navy'
                                        : 'border border-hairline hover:border-navy/50'
                                }`}
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        <FileSearch className="h-5 w-5 text-navy" />
                                        <h2 className="font-display text-sm font-semibold text-ink">
                                            Inspect a Single Document
                                        </h2>
                                    </div>
                                    {workflowMode === 'single_doc' && (
                                        <span className="rounded-full bg-navy px-2.5 py-0.5 text-xs font-semibold text-white">
                                            Selected
                                        </span>
                                    )}
                                </div>
                                <p className="text-sm leading-5 text-ink-muted">
                                    Drop one representative PDF, DOCX, or TXT file so Level 1 parses it locally and
                                    Schema Studio drafts custom fields with you.
                                </p>
                            </button>
                        </section>

                        {/* Conditional Detail Area */}
                        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
                            {/* Left 7 cols: Starter Templates */}
                            <section className="flex flex-col gap-3 lg:col-span-7">
                                <h3 className="font-display text-base font-semibold text-ink">
                                    Starter extraction templates
                                </h3>
                                <div className="grid grid-cols-1 items-stretch gap-3 sm:grid-cols-2">
                                    {templates.map((tpl) => {
                                        const active = tpl.id === selectedTemplate?.id;
                                        return (
                                            <button
                                                key={tpl.id}
                                                type="button"
                                                onClick={() => {
                                                    setWorkflowMode('template');
                                                    setSelectedTemplateId(tpl.id);
                                                }}
                                                aria-pressed={active}
                                                className={`flex h-full cursor-pointer flex-col justify-between gap-3 rounded-md bg-paper-white p-4 text-left transition-colors duration-100 ${
                                                    active
                                                        ? 'border-2 border-navy'
                                                        : 'border border-hairline hover:border-navy/50'
                                                }`}
                                            >
                                                <div className="flex flex-col gap-1">
                                                    <div className="flex items-start justify-between gap-2">
                                                        <span className="font-display text-sm font-semibold text-ink">
                                                            {tpl.name}
                                                        </span>
                                                        {active && (
                                                            <span className="shrink-0 rounded-full bg-navy px-2 py-0.5 text-[11px] font-semibold text-white">
                                                                Selected
                                                            </span>
                                                        )}
                                                    </div>
                                                    <p className="text-xs text-ink-muted tabular-nums">
                                                        {tpl.fields.length} typed fields · {tpl.category}
                                                    </p>
                                                </div>
                                                <div className="truncate font-mono text-xs text-ink-subtle">
                                                    {tpl.fields
                                                        .slice(0, 3)
                                                        .map((f) => f.key)
                                                        .join(', ')}
                                                    {tpl.fields.length > 3 ? '...' : ''}
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>
                            </section>

                            {/* Right 5 cols: Single Doc Upload / Selected Template Preview */}
                            <section className="flex flex-col gap-4 lg:col-span-5">
                                <h3 className="font-display text-base font-semibold text-ink">
                                    Or start from 1 sample document
                                </h3>
                                <div className="flex flex-col items-center gap-3 rounded-md border border-dashed border-outline bg-paper-white p-6 text-center">
                                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-stone text-navy">
                                        <UploadCloud className="h-5 w-5" />
                                    </div>
                                    <div className="flex flex-col gap-1">
                                        <span className="font-display text-sm font-semibold text-ink">
                                            Upload 1 PDF, DOCX, or TXT file
                                        </span>
                                        <p className="text-xs leading-[18px] text-ink-muted">
                                            Level 1 extracts text and anchors locally before you decide which columns to
                                            run on the full corpus.
                                        </p>
                                    </div>
                                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                                        <Link
                                            href="/sources"
                                            className="rounded border border-hairline bg-stone px-3 py-1.5 text-xs font-semibold text-ink transition-colors duration-100 hover:border-navy"
                                        >
                                            Go to Sources
                                        </Link>
                                        <Link
                                            href="/schema"
                                            className="rounded border border-hairline bg-paper-white px-3 py-1.5 text-xs font-semibold text-navy transition-colors duration-100 hover:bg-stone"
                                        >
                                            Open Schema Studio
                                        </Link>
                                    </div>
                                </div>

                                {selectedTemplate && (
                                    <div className="flex flex-col gap-2.5 rounded-md border border-hairline bg-stone p-4">
                                        <div className="flex items-center justify-between">
                                            <span className="text-[13px] font-semibold text-ink">
                                                Selected: {selectedTemplate.name}
                                            </span>
                                            <span className="font-mono text-xs text-ink-muted tabular-nums">
                                                {selectedTemplate.fields.length} fields
                                            </span>
                                        </div>
                                        <div className="flex flex-wrap gap-1.5">
                                            {selectedTemplate.fields.map((field) => (
                                                <span
                                                    key={field.key}
                                                    className="rounded border border-hairline bg-paper-white px-2 py-0.5 font-mono text-xs text-ink"
                                                >
                                                    {field.key}
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </section>
                        </div>

                        {/* Footer Action */}
                        <div className="flex items-center justify-between border-t border-hairline pt-4">
                            <button
                                type="button"
                                onClick={() => setStep(1)}
                                className="inline-flex cursor-pointer items-center gap-2 rounded border border-hairline bg-paper-white px-4 py-2 text-[13px] font-semibold text-ink transition-colors duration-100 hover:bg-stone"
                            >
                                <ArrowLeft className="h-4 w-4" />
                                <span>Back to AI Engine</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setStep(3)}
                                className="inline-flex cursor-pointer items-center gap-2 rounded bg-navy px-5 py-2.5 text-[13px] font-semibold text-white transition-colors duration-100 hover:bg-navy-hover"
                            >
                                <span>Preview Schema &amp; Cost Estimate</span>
                                <ArrowRight className="h-4 w-4" />
                            </button>
                        </div>
                    </div>
                )}

                {/* Step 3: Schema & Corpus Run */}
                {step === 3 && (
                    <div className="flex flex-col gap-6">
                        <div className="flex flex-col gap-2">
                            <h1 className="font-display text-[32px] leading-[40px] font-bold tracking-[-0.5px] text-ink">
                                Review schema and dry-run corpus cost
                            </h1>
                            <p className="max-w-prose text-[15px] leading-[22px] text-ink-muted">
                                <span className="font-semibold text-ink tabular-nums">
                                    {docCount} {docCount === 1 ? 'document' : 'documents'}
                                </span>{' '}
                                staged in your LanceDB collection. Confirm your schema fields and projected extraction
                                cost before jumping into Schema Studio or the Lens Grid.
                            </p>
                        </div>

                        {/* Corpus Source + Dry-Run Cost Summary */}
                        <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-12">
                            <article className="flex flex-col justify-between gap-4 rounded-md border border-hairline bg-paper-white p-5 lg:col-span-7">
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        <Files className="h-5 w-5 text-navy" />
                                        <h2 className="font-display text-sm font-semibold text-ink">
                                            Staged Document Corpus
                                        </h2>
                                    </div>
                                    <span className="rounded-full bg-verified-tint px-2.5 py-0.5 text-xs font-semibold text-verified tabular-nums">
                                        {docCount} ready · 0 dupes
                                    </span>
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div className="flex flex-col gap-1 rounded border border-hairline bg-stone p-3">
                                        <span className="text-xs font-semibold text-ink-muted">Collection Size</span>
                                        <span className="text-sm font-semibold text-ink tabular-nums">
                                            {totalChars.toLocaleString()} chars
                                        </span>
                                        <span className="font-mono text-xs text-ink-subtle tabular-nums">
                                            ~{estimatedTokens.toLocaleString()} input tokens
                                        </span>
                                    </div>
                                    <div className="flex flex-col gap-1 rounded border border-hairline bg-stone p-3">
                                        <span className="text-xs font-semibold text-ink-muted">Extraction Mode</span>
                                        <span className="text-sm font-semibold text-ink">
                                            {engineMode === 'local_only' ? '100% Local AI' : 'Landmark-1 BYOK'}
                                        </span>
                                        <span className="font-mono text-xs text-ink-subtle">
                                            {engineMode === 'local_only'
                                                ? 'No external calls'
                                                : '$0.042/M input · $0 output'}
                                        </span>
                                    </div>
                                </div>
                            </article>

                            <article className="flex flex-col justify-between gap-4 rounded-md border border-hairline bg-paper-white p-5 lg:col-span-5">
                                <div className="flex items-center justify-between gap-2">
                                    <h2 className="font-display text-sm font-semibold text-ink">
                                        Dry-Run Cost Estimate
                                    </h2>
                                    <span
                                        className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-semibold tabular-nums ${
                                            projectedExtractionCost === 0
                                                ? 'bg-verified-tint text-verified'
                                                : 'bg-review-tint text-review'
                                        }`}
                                    >
                                        ~{formatUsd(projectedExtractionCost)} USD
                                    </span>
                                </div>
                                <div className="flex flex-col gap-2 text-xs">
                                    <div className="flex justify-between">
                                        <span className="text-ink-muted">Level 1 Parse &amp; Chunker (Rust)</span>
                                        <span className="font-mono font-medium text-verified tabular-nums">$0.000</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-ink-muted">
                                            {engineMode === 'local_only'
                                                ? 'Local Extraction (Ollama)'
                                                : 'Landmark-1 ($0.042/M input · $0 output)'}
                                        </span>
                                        <span className="font-mono font-medium text-ink tabular-nums">
                                            {formatUsd(projectedExtractionCost)}
                                        </span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-ink-muted">Local ONNX Embeddings ({docCount} docs)</span>
                                        <span className="font-mono font-medium text-verified tabular-nums">$0.000</span>
                                    </div>
                                </div>
                            </article>
                        </div>

                        {/* Template Switcher + Configuration Table */}
                        <section className="flex flex-col gap-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <h2 className="font-display text-lg font-semibold text-ink">
                                    Template configuration: {selectedTemplate?.name ?? 'SaaS Contract'}
                                </h2>
                                <div className="flex items-center gap-2 text-xs text-ink-muted">
                                    <span>Auto-approve threshold:</span>
                                    <span className="rounded bg-stone-container px-2 py-0.5 font-mono font-medium text-ink tabular-nums">
                                        ≥ {settings.confidence_threshold.toFixed(2)}
                                    </span>
                                </div>
                            </div>

                            {/* Quick template pills */}
                            <div className="flex flex-wrap gap-1.5">
                                {templates.map((tpl) => {
                                    const active = tpl.id === selectedTemplate?.id;
                                    return (
                                        <button
                                            key={tpl.id}
                                            type="button"
                                            onClick={() => setSelectedTemplateId(tpl.id)}
                                            className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition-colors duration-100 ${
                                                active
                                                    ? 'bg-navy text-white'
                                                    : 'border border-hairline bg-paper-white text-ink-muted hover:border-navy hover:text-ink'
                                            }`}
                                        >
                                            {tpl.name}
                                        </button>
                                    );
                                })}
                            </div>

                            <div className="w-full overflow-x-auto rounded-md border border-hairline bg-paper-white">
                                <table className="w-full border-collapse text-left">
                                    <thead className="border-b border-hairline bg-stone">
                                        <tr>
                                            <th
                                                scope="col"
                                                className="px-4 py-2.5 text-xs font-semibold tracking-wider text-ink-muted uppercase"
                                            >
                                                Field Key
                                            </th>
                                            <th
                                                scope="col"
                                                className="px-4 py-2.5 text-xs font-semibold tracking-wider text-ink-muted uppercase"
                                            >
                                                Type
                                            </th>
                                            <th
                                                scope="col"
                                                className="px-4 py-2.5 text-xs font-semibold tracking-wider text-ink-muted uppercase"
                                            >
                                                Extraction Prompt
                                            </th>
                                            <th
                                                scope="col"
                                                className="px-4 py-2.5 text-xs font-semibold tracking-wider text-ink-muted uppercase"
                                            >
                                                Required
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-hairline text-sm">
                                        {(selectedTemplate?.fields ?? []).map((field) => (
                                            <tr key={field.key} className="hover:bg-stone/40">
                                                <td className="px-4 py-2.5 font-mono text-[13px] font-medium text-ink">
                                                    {field.key}
                                                </td>
                                                <td className="px-4 py-2.5 font-mono text-xs text-ink-muted">
                                                    {field.data_type}
                                                </td>
                                                <td className="px-4 py-2.5 text-ink">{field.prompt}</td>
                                                <td className="px-4 py-2.5 text-xs">
                                                    {field.required ? (
                                                        <span className="inline-flex rounded-full bg-verified-tint px-2 py-0.5 font-semibold text-verified">
                                                            Required
                                                        </span>
                                                    ) : (
                                                        <span className="text-ink-subtle">Optional</span>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </section>

                        {/* Footer Actions */}
                        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-4">
                            <button
                                type="button"
                                onClick={() => setStep(2)}
                                className="inline-flex cursor-pointer items-center gap-2 rounded border border-hairline bg-paper-white px-4 py-2 text-[13px] font-semibold text-ink transition-colors duration-100 hover:bg-stone"
                            >
                                <ArrowLeft className="h-4 w-4" />
                                <span>Back to Templates</span>
                            </button>
                            <div className="flex flex-wrap items-center gap-2.5">
                                <Link
                                    href="/schema"
                                    className="inline-flex items-center gap-2 rounded border border-hairline bg-paper-white px-4 py-2.5 text-[13px] font-semibold text-ink transition-colors duration-100 hover:border-navy hover:text-navy"
                                >
                                    <Braces className="h-4 w-4" />
                                    <span>Customize in Schema Studio</span>
                                </Link>
                                <Link
                                    href="/"
                                    className="inline-flex items-center gap-2 rounded bg-navy px-5 py-2.5 text-[13px] font-semibold text-white transition-colors duration-100 hover:bg-navy-hover"
                                >
                                    {workflowMode === 'single_doc' ? (
                                        <Table2 className="h-4 w-4" />
                                    ) : (
                                        <Play className="h-4 w-4" />
                                    )}
                                    <span>{docCount > 0 ? `Open Lens Grid (${docCount} Docs)` : 'Open Lens Grid'}</span>
                                </Link>
                            </div>
                        </div>
                    </div>
                )}
            </WalkthroughLayout>
        </>
    );
}
