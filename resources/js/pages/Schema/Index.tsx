import { Head, Link, router } from '@inertiajs/react';
import {
    AlertTriangle,
    CheckCircle2,
    Coins,
    Eye,
    FileText,
    Lock,
    Play,
    Plus,
    ShieldCheck,
    Sparkles,
    Trash2,
    X,
} from 'lucide-react';
import { type ReactNode, useMemo, useState } from 'react';
import { StudioLayout } from '../../layouts/StudioLayout';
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
    is_custom?: boolean;
    fields: SchemaFieldSpec[];
}

interface PreviewFieldResult {
    field_key: string;
    field_label: string;
    data_type: string;
    value_raw: string;
    value_normalized: string;
    char_start: number;
    char_end: number;
    page_number: number;
    confidence: number;
    origin: string;
    found: boolean;
}

interface PreviewDocResult {
    doc_id: string;
    filename: string;
    source_type: string;
    char_count: number;
    estimated_tokens: number;
    snippet_text: string;
    fields: PreviewFieldResult[];
}

interface LandmarkPreviewResponse {
    template_id: string;
    template_name: string;
    origin: string;
    landbase_configured: boolean;
    docs_previewed: number;
    total_collection_docs: number;
    input_rate_per_million_usd: number;
    output_rate_per_million_usd: number;
    preview_input_tokens: number;
    preview_cost_usd: number;
    collection_input_tokens: number;
    collection_cost_usd: number;
    docs: PreviewDocResult[];
}

interface Props {
    templates: SchemaTemplate[];
    preview: LandmarkPreviewResponse;
    settings: WorkspaceSettings;
    liveError?: string | null;
}

const TYPE_STYLES: Record<string, string> = {
    string: 'bg-stone text-ink-muted border border-hairline',
    currency: 'bg-verified-tint text-verified border border-verified/20',
    date: 'bg-override-tint text-override border border-override/20',
    bool: 'bg-review-tint text-review border border-review/20',
    number: 'bg-stone-container text-ink border border-hairline',
};

function renderHighlightedSnippet(
    text: string,
    fields: PreviewFieldResult[],
    focusedKey: string | null,
): ReactNode {
    const spans = fields
        .filter((f) => f.found && f.char_end > f.char_start && f.char_end <= text.length)
        .filter((f) => (focusedKey ? f.field_key === focusedKey : true))
        .sort((a, b) => a.char_start - b.char_start || b.char_end - a.char_end);

    if (spans.length === 0) {
        return text;
    }

    const nodes: ReactNode[] = [];
    let cursor = 0;

    for (const span of spans) {
        if (span.char_start < cursor) {
            continue;
        }
        if (span.char_start > cursor) {
            nodes.push(text.slice(cursor, span.char_start));
        }
        const isFocused = focusedKey === span.field_key;
        nodes.push(
            <mark
                key={`${span.field_key}-${span.char_start}`}
                title={`${span.field_label}: ${span.value_normalized} (${Math.round(span.confidence * 100)}%) [${span.char_start}, ${span.char_end}]`}
                className={`rounded-sm px-0.5 py-px font-medium transition ${
                    isFocused
                        ? 'bg-override-tint text-override ring-1 ring-override/40'
                        : 'bg-review-tint text-review ring-1 ring-review/30'
                }`}
            >
                {text.slice(span.char_start, span.char_end)}
            </mark>,
        );
        cursor = span.char_end;
    }

    if (cursor < text.length) {
        nodes.push(text.slice(cursor));
    }

    return nodes;
}

export default function SchemaIndex({ templates, preview, settings, liveError }: Props) {
    const [runningTemplate, setRunningTemplate] = useState<string | null>(null);
    const [runningBatch, setRunningBatch] = useState(false);
    const [focusedFieldByDoc, setFocusedFieldByDoc] = useState<Record<string, string | null>>({});
    const [showCreate, setShowCreate] = useState(false);
    const [newName, setNewName] = useState('');
    const [newCategory, setNewCategory] = useState('Custom');
    const [newDescription, setNewDescription] = useState('');
    const [savingTemplate, setSavingTemplate] = useState(false);
    const [newFields, setNewFields] = useState<SchemaFieldSpec[]>([
        {
            key: 'vendor',
            label: 'Entity / Vendor',
            data_type: 'string',
            prompt: 'Primary party or company name.',
            required: true,
        },
        {
            key: 'annual_value',
            label: 'Amount ($)',
            data_type: 'currency',
            prompt: 'Headline dollar commitment or total.',
            required: false,
        },
    ]);

    const activeTemplate = useMemo(
        () => templates.find((t) => t.id === preview.template_id) ?? templates[0],
        [templates, preview.template_id],
    );

    const addFieldRow = () => {
        setNewFields((prev) => [
            ...prev,
            { key: '', label: '', data_type: 'string', prompt: '', required: false },
        ]);
    };

    const removeFieldRow = (idx: number) => {
        setNewFields((prev) => prev.filter((_, i) => i !== idx));
    };

    const updateFieldRow = (idx: number, patch: Partial<SchemaFieldSpec>) => {
        setNewFields((prev) => prev.map((f, i) => (i === idx ? { ...f, ...patch } : f)));
    };

    const createTemplate = (e: React.FormEvent) => {
        e.preventDefault();
        if (!newName.trim()) return;
        const normalizedFields = newFields
            .filter((f) => f.label.trim().length > 0)
            .map((f) => ({
                ...f,
                key:
                    f.key.trim() ||
                    f.label
                        .toLowerCase()
                        .replace(/[^a-z0-9]+/g, '_')
                        .replace(/^_|_$/g, ''),
            }));
        setSavingTemplate(true);
        router.post(
            '/schema/templates',
            {
                name: newName.trim(),
                category: newCategory.trim() || 'Custom',
                description: newDescription.trim(),
                fields_json: JSON.stringify(normalizedFields),
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setShowCreate(false);
                    setNewName('');
                    setNewDescription('');
                },
                onFinish: () => setSavingTemplate(false),
            },
        );
    };

    const deleteTemplate = (templateId: string) => {
        router.post('/schema/templates/delete', { template_id: templateId }, { preserveScroll: true });
    };

    const runPreview = (templateId: string) => {
        setRunningTemplate(templateId);
        router.post(
            '/schema/preview',
            { template_id: templateId },
            {
                preserveScroll: true,
                onFinish: () => {
                    setRunningTemplate(null);
                    setFocusedFieldByDoc({});
                },
            },
        );
    };

    const runFullCollection = () => {
        setRunningBatch(true);
        router.post(
            '/schema/run',
            { template_id: preview.template_id },
            {
                onFinish: () => setRunningBatch(false),
            },
        );
    };

    const toggleFocus = (docId: string, fieldKey: string) => {
        setFocusedFieldByDoc((prev) => ({
            ...prev,
            [docId]: prev[docId] === fieldKey ? null : fieldKey,
        }));
    };

    const isLiveLandmark = settings.landbase_configured;

    return (
        <StudioLayout
            title="Schema Studio — Landmark-1"
            subtitle="Typed extraction specs · 3-document dry-run sandbox with exact character spans"
            actions={
                <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded border border-hairline bg-stone px-2.5 py-1 font-mono text-[11px] font-medium text-ink-muted tabular-nums">
                        <Coins className="h-3.5 w-3.5 text-review" />$
                        {preview.input_rate_per_million_usd.toFixed(3)}/M input · $0 output
                    </span>
                    <button
                        type="button"
                        onClick={() => setShowCreate(true)}
                        className="inline-flex items-center gap-1.5 rounded bg-navy px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-navy-hover"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        New template
                    </button>
                </div>
            }
        >
            <Head title="Schema Studio — LanceLens" />

            {liveError && (
                <div className="mb-5 flex items-start gap-2.5 rounded-md border border-conflict/25 bg-conflict-tint px-4 py-3 text-xs text-conflict-ink">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-conflict" />
                    <div>
                        <span className="font-semibold">Landbase API fallback:</span> {liveError} —
                        showing local exact-span preview instead. Check{' '}
                        <code className="font-mono font-medium">LANDBASE_API_KEY</code> and{' '}
                        <code className="font-mono font-medium">LANDBASE_API_URL</code> in{' '}
                        <code className="font-mono font-medium">.env</code>.
                    </div>
                </div>
            )}

            <div
                className={`mb-6 flex flex-wrap items-center justify-between gap-3 rounded-md border px-4 py-3 ${
                    isLiveLandmark
                        ? 'border-verified/25 bg-verified-tint'
                        : 'border-hairline bg-paper-white'
                }`}
            >
                <div className="flex items-center gap-3">
                    <div
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded ${
                            isLiveLandmark
                                ? 'bg-paper-white text-verified border border-verified/20'
                                : 'bg-review-tint text-review border border-review/20'
                        }`}
                    >
                        {isLiveLandmark ? (
                            <ShieldCheck className="h-4 w-4" />
                        ) : (
                            <Lock className="h-4 w-4" />
                        )}
                    </div>
                    <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-ink">
                            <span>
                                {isLiveLandmark
                                    ? 'Landmark-1 live extraction active'
                                    : 'Simulated local preview (add Landbase key in Settings)'}
                            </span>
                            <span
                                className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-medium ${
                                    isLiveLandmark
                                        ? 'bg-paper-white text-verified border border-verified/20'
                                        : 'bg-review-tint text-review border border-review/20'
                                }`}
                            >
                                {preview.origin}
                            </span>
                        </div>
                        <p
                            className={`mt-0.5 text-[11px] ${
                                isLiveLandmark ? 'text-verified' : 'text-ink-muted'
                            }`}
                        >
                            {isLiveLandmark
                                ? 'BYOK Landbase key configured. Dry-run previews estimate token spend before indexing the full collection.'
                                : 'No documents leave this machine. Local exact-span preview simulates Landmark-1 output before you add an API key.'}
                        </p>
                    </div>
                </div>

                {!isLiveLandmark && (
                    <Link
                        href="/settings"
                        className="rounded border border-hairline bg-paper-white px-3 py-1.5 text-xs font-semibold text-ink transition hover:border-navy hover:text-navy"
                    >
                        Configure key
                    </Link>
                )}
            </div>

            {showCreate && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                    <div
                        className="fixed inset-0 bg-ink/35 backdrop-blur-[1px]"
                        onClick={() => setShowCreate(false)}
                    />
                    <form
                        onSubmit={createTemplate}
                        className="relative z-10 w-full max-w-2xl rounded-lg border border-hairline bg-paper-white p-6 shadow-xl"
                    >
                        <div className="flex items-start justify-between border-b border-hairline pb-4">
                            <div>
                                <h2 className="font-display text-base font-semibold text-ink">
                                    Create custom template
                                </h2>
                                <p className="mt-0.5 text-xs text-ink-muted">
                                    Define typed fields and natural-language Landmark-1 prompts.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowCreate(false)}
                                className="rounded p-1 text-ink-subtle transition hover:bg-stone hover:text-ink"
                                aria-label="Close modal"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <label className="flex flex-col gap-1">
                                <span className="text-xs font-semibold text-ink">
                                    Template name
                                </span>
                                <input
                                    type="text"
                                    required
                                    value={newName}
                                    onChange={(e) => setNewName(e.target.value)}
                                    placeholder="e.g., Support escalation"
                                    className="rounded border border-hairline bg-paper px-3 py-2 text-xs text-ink outline-none transition placeholder:text-ink-subtle focus:border-navy focus:bg-paper-white focus:ring-1 focus:ring-navy"
                                />
                            </label>
                            <label className="flex flex-col gap-1">
                                <span className="text-xs font-semibold text-ink">Category</span>
                                <input
                                    type="text"
                                    value={newCategory}
                                    onChange={(e) => setNewCategory(e.target.value)}
                                    placeholder="e.g., Customer Ops"
                                    className="rounded border border-hairline bg-paper px-3 py-2 text-xs text-ink outline-none transition placeholder:text-ink-subtle focus:border-navy focus:bg-paper-white focus:ring-1 focus:ring-navy"
                                />
                            </label>
                        </div>
                        <label className="mt-3 flex flex-col gap-1">
                            <span className="text-xs font-semibold text-ink">Description</span>
                            <input
                                type="text"
                                value={newDescription}
                                onChange={(e) => setNewDescription(e.target.value)}
                                placeholder="Short description of what this template extracts..."
                                className="w-full rounded border border-hairline bg-paper px-3 py-2 text-xs text-ink outline-none transition placeholder:text-ink-subtle focus:border-navy focus:bg-paper-white focus:ring-1 focus:ring-navy"
                            />
                        </label>

                        <div className="mt-5">
                            <div className="mb-2 flex items-center justify-between">
                                <span className="text-xs font-semibold text-ink">Field specs</span>
                                <span className="font-mono text-[11px] text-ink-subtle tabular-nums">
                                    {newFields.length} fields
                                </span>
                            </div>
                            <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
                                {newFields.map((field, idx) => (
                                    <div
                                        key={idx}
                                        className="grid grid-cols-12 items-center gap-2 rounded border border-hairline bg-stone p-2"
                                    >
                                        <input
                                            type="text"
                                            value={field.label}
                                            onChange={(e) =>
                                                updateFieldRow(idx, { label: e.target.value })
                                            }
                                            placeholder="Field label"
                                            className="col-span-3 rounded border border-hairline bg-paper-white px-2.5 py-1.5 text-xs text-ink outline-none focus:border-navy focus:ring-1 focus:ring-navy"
                                        />
                                        <select
                                            value={field.data_type}
                                            onChange={(e) =>
                                                updateFieldRow(idx, { data_type: e.target.value })
                                            }
                                            className="col-span-2 rounded border border-hairline bg-paper-white px-2 py-1.5 font-mono text-[11px] text-ink outline-none focus:border-navy focus:ring-1 focus:ring-navy"
                                        >
                                            <option value="string">string</option>
                                            <option value="currency">currency</option>
                                            <option value="date">date</option>
                                            <option value="bool">bool</option>
                                            <option value="number">number</option>
                                        </select>
                                        <input
                                            type="text"
                                            value={field.prompt}
                                            onChange={(e) =>
                                                updateFieldRow(idx, { prompt: e.target.value })
                                            }
                                            placeholder="Landmark-1 extraction prompt..."
                                            className="col-span-6 rounded border border-hairline bg-paper-white px-2.5 py-1.5 text-xs text-ink outline-none focus:border-navy focus:ring-1 focus:ring-navy"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => removeFieldRow(idx)}
                                            className="col-span-1 flex justify-center rounded p-1 text-ink-subtle transition hover:bg-conflict-tint hover:text-conflict"
                                            aria-label="Remove field"
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div className="mt-5 flex items-center justify-between border-t border-hairline pt-4">
                            <button
                                type="button"
                                onClick={addFieldRow}
                                className="inline-flex items-center gap-1.5 rounded border border-hairline bg-paper-white px-3 py-1.5 text-xs font-semibold text-ink transition hover:bg-stone"
                            >
                                <Plus className="h-3.5 w-3.5" />
                                Add field
                            </button>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => setShowCreate(false)}
                                    className="rounded border border-hairline bg-paper-white px-3.5 py-1.5 text-xs font-semibold text-ink-muted transition hover:bg-stone hover:text-ink"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={savingTemplate || !newName.trim()}
                                    className="rounded bg-navy px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-navy-hover disabled:opacity-50"
                                >
                                    {savingTemplate ? 'Saving...' : 'Create & preview'}
                                </button>
                            </div>
                        </div>
                    </form>
                </div>
            )}

            <section className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
                {templates.map((template) => {
                    const isActive = template.id === preview.template_id;
                    const isRunning = runningTemplate === template.id;
                    return (
                        <div
                            key={template.id}
                            className={`group flex flex-col rounded-md border bg-paper-white p-4 text-left transition ${
                                isActive
                                    ? 'border-navy ring-1 ring-navy/20'
                                    : 'border-hairline hover:border-navy/40'
                            }`}
                        >
                            <div className="flex w-full items-start justify-between gap-2">
                                <button
                                    type="button"
                                    onClick={() => runPreview(template.id)}
                                    disabled={runningTemplate !== null}
                                    className="min-w-0 flex-1 text-left"
                                >
                                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-ink-subtle">
                                        <span>{template.category}</span>
                                        {template.is_custom && (
                                            <span className="rounded bg-verified-tint px-1.5 py-px text-[10px] font-semibold text-verified">
                                                Custom
                                            </span>
                                        )}
                                    </div>
                                    <div className="mt-1 font-display text-sm font-semibold text-ink">
                                        {template.name}
                                    </div>
                                </button>
                                <div className="flex items-center gap-1 shrink-0">
                                    {template.is_custom && (
                                        <button
                                            type="button"
                                            onClick={() => deleteTemplate(template.id)}
                                            className="rounded p-1 text-ink-subtle transition hover:bg-conflict-tint hover:text-conflict"
                                            title="Delete custom template"
                                            aria-label={`Delete ${template.name}`}
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => runPreview(template.id)}
                                        disabled={runningTemplate !== null}
                                    >
                                        {isActive ? (
                                            <span className="inline-flex items-center gap-1 rounded-full bg-navy px-2 py-0.5 text-[10px] font-semibold text-white">
                                                <CheckCircle2 className="h-3 w-3" /> Active
                                            </span>
                                        ) : (
                                            <span className="inline-flex items-center gap-1 rounded-full border border-hairline bg-stone px-2 py-0.5 text-[10px] font-semibold text-ink-muted transition group-hover:border-navy/40 group-hover:text-navy">
                                                <Play className="h-2.5 w-2.5" />
                                                {isRunning ? 'Running...' : 'Preview'}
                                            </span>
                                        )}
                                    </button>
                                </div>
                            </div>
                            <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-ink-muted">
                                {template.description}
                            </p>
                            <div className="mt-auto pt-3">
                                <div className="flex items-center justify-between border-t border-hairline pt-2.5 text-[11px] font-medium text-ink-subtle tabular-nums">
                                    <span>{template.fields.length} typed fields</span>
                                    <span className="font-mono text-[10px]">3-doc dry run</span>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </section>

            <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-12">
                <section className="overflow-hidden rounded-md border border-hairline bg-paper-white lg:col-span-4 lg:self-start">
                    <div className="flex items-center justify-between border-b border-hairline bg-stone px-4 py-3">
                        <h2 className="flex items-center gap-1.5 font-display text-sm font-semibold text-ink">
                            <Sparkles className="h-4 w-4 text-navy" />
                            Adjust field specs
                        </h2>
                        <span className="rounded border border-hairline bg-paper-white px-2 py-0.5 font-mono text-[10px] font-medium text-ink-muted tabular-nums">
                            {activeTemplate?.fields.length ?? 0} fields
                        </span>
                    </div>
                    <div className="px-4 py-3 border-b border-hairline bg-paper">
                        <p className="text-xs leading-relaxed text-ink-muted">
                            Natural-language prompts guide Landmark-1 System One extraction with
                            exact character-span grounding.
                        </p>
                    </div>

                    <ul className="divide-y divide-hairline">
                        {activeTemplate?.fields.map((field) => (
                            <li key={field.key} className="px-4 py-3.5 transition hover:bg-paper/60">
                                <div className="flex items-center gap-2">
                                    <span className="text-xs font-semibold text-ink">
                                        {field.label}
                                    </span>
                                    <span
                                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                                            TYPE_STYLES[field.data_type] ?? TYPE_STYLES.string
                                        }`}
                                    >
                                        {field.data_type}
                                    </span>
                                    {field.required && (
                                        <span className="ml-auto rounded bg-stone px-1.5 py-0.5 text-[10px] font-semibold text-ink-subtle">
                                            req
                                        </span>
                                    )}
                                </div>
                                <div className="mt-1 font-mono text-[11px] font-medium text-navy">
                                    {field.key}
                                </div>
                                <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                                    {field.prompt}
                                </p>
                            </li>
                        ))}
                    </ul>
                </section>

                <section className="space-y-4 lg:col-span-8">
                    <div className="overflow-hidden rounded-md border border-hairline bg-paper-white">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline bg-stone px-4 py-2.5">
                            <div className="flex flex-wrap items-center gap-2">
                                <h2 className="font-display text-sm font-semibold text-ink">
                                    Dry-run cost estimate
                                </h2>
                                <span className="rounded-full bg-review-tint px-2.5 py-0.5 font-mono text-[11px] font-medium text-review tabular-nums">
                                    ${preview.input_rate_per_million_usd.toFixed(3)}/M input · $0 output
                                </span>
                            </div>
                            <button
                                type="button"
                                onClick={runFullCollection}
                                disabled={runningBatch || preview.total_collection_docs === 0}
                                className="inline-flex items-center gap-1.5 rounded bg-navy px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-navy-hover disabled:opacity-60 tabular-nums"
                            >
                                <Play className="h-3.5 w-3.5" />
                                {runningBatch
                                    ? 'Running extraction...'
                                    : `Run on Full Collection (${preview.total_collection_docs} docs · ~$${preview.collection_cost_usd.toFixed(6)})`}
                            </button>
                        </div>
                        <div className="grid grid-cols-1 divide-y divide-hairline sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                            <div className="px-4 py-3.5">
                                <div className="text-[11px] font-semibold text-ink-muted">
                                    Dry-run preview ({preview.docs_previewed} docs)
                                </div>
                                <div className="mt-1 font-mono text-lg font-semibold text-ink tabular-nums">
                                    ${preview.preview_cost_usd.toFixed(6)}
                                </div>
                                <div className="mt-0.5 text-[11px] text-ink-subtle tabular-nums">
                                    ~{preview.preview_input_tokens.toLocaleString()} input tokens
                                </div>
                            </div>

                            <div className="px-4 py-3.5">
                                <div className="text-[11px] font-semibold text-ink-muted">
                                    Full collection ({preview.total_collection_docs} docs)
                                </div>
                                <div className="mt-1 font-mono text-lg font-semibold text-verified tabular-nums">
                                    ${preview.collection_cost_usd.toFixed(6)}
                                </div>
                                <div className="mt-0.5 text-[11px] text-ink-subtle tabular-nums">
                                    ~{preview.collection_input_tokens.toLocaleString()} input tokens
                                </div>
                            </div>

                            <div className="px-4 py-3.5">
                                <div className="text-[11px] font-semibold text-ink-muted">
                                    Landmark-1 pricing
                                </div>
                                <div className="mt-1 font-mono text-lg font-semibold text-navy tabular-nums">
                                    ${preview.input_rate_per_million_usd.toFixed(3)}/M
                                </div>
                                <div className="mt-0.5 text-[11px] text-ink-subtle tabular-nums">
                                    $0.000 output tokens (span-only)
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="space-y-4">
                        {preview.docs.map((doc) => {
                            const focusedKey = focusedFieldByDoc[doc.doc_id] ?? null;
                            const foundCount = doc.fields.filter((f) => f.found).length;
                            return (
                                <article
                                    key={doc.doc_id}
                                    className="overflow-hidden rounded-md border border-hairline bg-paper-white"
                                >
                                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline bg-stone px-4 py-2.5">
                                        <div className="flex min-w-0 items-center gap-2">
                                            <FileText className="h-3.5 w-3.5 shrink-0 text-navy" />
                                            <span className="truncate font-mono text-xs font-semibold text-ink">
                                                {doc.filename}
                                            </span>
                                            <span className="rounded border border-hairline bg-paper-white px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">
                                                {doc.source_type}
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-3 font-mono text-[11px] text-ink-muted tabular-nums">
                                            <span>
                                                {foundCount}/{doc.fields.length} spans matched
                                            </span>
                                            <span className="text-ink-subtle">
                                                ~{doc.estimated_tokens} tok
                                            </span>
                                        </div>
                                    </div>

                                    <div className="p-4">
                                        <pre className="max-h-52 overflow-y-auto rounded border border-hairline bg-paper p-3.5 font-sans text-xs leading-relaxed whitespace-pre-wrap text-ink">
                                            {renderHighlightedSnippet(
                                                doc.snippet_text,
                                                doc.fields,
                                                focusedKey,
                                            )}
                                        </pre>

                                        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                                            {doc.fields.map((field) => {
                                                const isFocused = focusedKey === field.field_key;
                                                const meetsThreshold =
                                                    field.confidence >=
                                                    settings.confidence_threshold;
                                                return (
                                                    <button
                                                        key={field.field_key}
                                                        type="button"
                                                        onClick={() =>
                                                            field.found &&
                                                            toggleFocus(doc.doc_id, field.field_key)
                                                        }
                                                        disabled={!field.found}
                                                        className={`flex items-start justify-between gap-2 rounded border px-3 py-2 text-left transition ${
                                                            !field.found
                                                                ? 'border-dashed border-hairline bg-paper/70 opacity-65'
                                                                : isFocused
                                                                  ? 'border-override bg-override-tint ring-1 ring-override/30'
                                                                  : 'border-hairline bg-paper-white hover:border-navy/40 hover:bg-paper/60'
                                                        }`}
                                                    >
                                                        <div className="min-w-0">
                                                            <div className="flex items-center gap-1.5">
                                                                <span className="text-[11px] font-semibold text-ink-muted">
                                                                    {field.field_label}
                                                                </span>
                                                                {field.found && (
                                                                    <Eye
                                                                        className={`h-3 w-3 ${
                                                                            isFocused
                                                                                ? 'text-override'
                                                                                : 'text-ink-subtle'
                                                                        }`}
                                                                    />
                                                                )}
                                                            </div>
                                                            <div className="mt-0.5 truncate text-xs font-semibold text-ink">
                                                                {field.found
                                                                    ? field.value_normalized
                                                                    : 'No span match'}
                                                            </div>
                                                        </div>
                                                        {field.found && (
                                                            <div className="shrink-0 text-right tabular-nums">
                                                                <div
                                                                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                                                                        meetsThreshold
                                                                            ? 'bg-verified-tint text-verified'
                                                                            : 'bg-review-tint text-review'
                                                                    }`}
                                                                >
                                                                    {Math.round(
                                                                        field.confidence * 100,
                                                                    )}
                                                                    %
                                                                </div>
                                                                <div className="mt-1 font-mono text-[10px] text-ink-subtle">
                                                                    [{field.char_start}–
                                                                    {field.char_end}]
                                                                </div>
                                                            </div>
                                                        )}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                </section>
            </div>
        </StudioLayout>
    );
}
