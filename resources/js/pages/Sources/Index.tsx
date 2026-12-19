import { Head, router } from '@inertiajs/react';
import { Code2, HardDrive, Sparkles, Trash2, Upload } from 'lucide-react';
import { useState } from 'react';
import { GDriveSyncCard } from '../../components/GDriveSyncCard';
import { StudioLayout } from '../../layouts/StudioLayout';
import type { SourceDocument, WorkspaceSettings } from '../../types/lancelens';
import { formatBytes } from '../../types/lancelens';

interface Props {
    sources: SourceDocument[];
    chunkCount: number;
    settings: WorkspaceSettings;
    estimatedLandmarkCost: number;
}

export default function SourcesIndex({
    sources,
    chunkCount,
    settings,
    estimatedLandmarkCost,
}: Props) {
    const [filename, setFilename] = useState('');
    const [content, setContent] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const ingest = (e: React.FormEvent) => {
        e.preventDefault();
        if (!content.trim()) return;
        setSubmitting(true);
        router.post(
            '/sources',
            {
                filename: filename.trim() || 'new_contract.txt',
                content,
                source_type: 'upload',
            },
            {
                onFinish: () => {
                    setSubmitting(false);
                    setFilename('');
                    setContent('');
                },
            },
        );
    };

    return (
        <StudioLayout
            title="Sources & Sync"
            subtitle="SHA-256 deduplicated · Inline < 5 MB, URI-ref ≥ 5 MB · Level 1 deterministic parser"
        >
            <Head title="Sources — LanceLens" />

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <form
                    onSubmit={ingest}
                    className="overflow-hidden rounded-md border border-hairline bg-paper-white lg:col-span-7"
                >
                    <div className="flex items-center justify-between border-b border-hairline bg-stone px-5 py-3">
                        <h2 className="font-display text-sm font-semibold text-ink">
                            Ingest document (Level 1)
                        </h2>
                        <span className="inline-flex items-center gap-1 rounded-full bg-verified-tint px-2.5 py-0.5 text-[10px] font-semibold text-verified">
                            <Code2 className="h-3 w-3" /> Zero API key
                        </span>
                    </div>

                    <div className="p-5">
                        <p className="text-xs text-ink-muted">
                            Paste text or Markdown to run instant SHA-256 hashing, chunking, and
                            deterministic span extraction in Rust.
                        </p>

                        <div className="mt-4 space-y-3">
                            <input
                                type="text"
                                value={filename}
                                onChange={(e) => setFilename(e.target.value)}
                                placeholder="Filename (e.g., Atlas_MSA_2027.md)"
                                className="w-full rounded-md border border-hairline bg-paper px-3 py-2 text-xs text-ink outline-none transition placeholder:text-ink-subtle focus:border-navy focus:bg-paper-white focus:ring-1 focus:ring-navy"
                            />
                            <textarea
                                rows={5}
                                value={content}
                                onChange={(e) => setContent(e.target.value)}
                                placeholder="Annual fee: $75,000 billed Net 30. Renewal date: 2027-06-30."
                                className="w-full rounded-md border border-hairline bg-paper px-3 py-2 font-mono text-xs leading-relaxed text-ink outline-none transition placeholder:font-sans placeholder:text-ink-subtle focus:border-navy focus:bg-paper-white focus:ring-1 focus:ring-navy"
                            />
                            <button
                                type="submit"
                                disabled={submitting || !content.trim()}
                                className="inline-flex items-center gap-1.5 rounded-md bg-navy px-4 py-2 text-xs font-semibold text-white transition hover:bg-navy-hover disabled:opacity-50"
                            >
                                <Upload className="h-3.5 w-3.5" />
                                {submitting ? 'Parsing...' : 'Parse & Index'}
                            </button>
                        </div>
                    </div>
                </form>

                <div className="space-y-4 lg:col-span-5">
                    <GDriveSyncCard
                        connected={settings.gdrive_connected}
                        folder={settings.gdrive_folder}
                    />

                    <div className="overflow-hidden rounded-md border border-hairline bg-paper-white">
                        <div className="flex items-center justify-between border-b border-hairline bg-stone px-5 py-3">
                            <div className="flex items-center gap-2 font-display text-sm font-semibold text-ink">
                                <Sparkles className="h-4 w-4 text-review" />
                                Landmark-1 dry-run estimate
                            </div>
                            <span className="rounded-full bg-review-tint px-2 py-0.5 text-[10px] font-semibold text-review">
                                Dry run
                            </span>
                        </div>
                        <div className="p-5">
                            <p className="text-xs text-ink-muted tabular-nums">
                                Projected System One input-only cost across {sources.length} docs (
                                {chunkCount} chunks):
                            </p>
                            <div className="mt-2 font-display text-2xl font-bold text-ink tabular-nums">
                                ${estimatedLandmarkCost.toFixed(6)}
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <section className="mt-6 overflow-hidden rounded-md border border-hairline bg-paper-white">
                <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                        <thead>
                            <tr className="border-b border-hairline bg-stone text-[11px] font-semibold tracking-wide text-ink-muted uppercase">
                                <th className="px-4 py-2.5">File</th>
                                <th className="px-4 py-2.5">Source</th>
                                <th className="px-4 py-2.5">Storage policy</th>
                                <th className="px-4 py-2.5">SHA-256</th>
                                <th className="px-4 py-2.5 text-right">Size</th>
                                <th className="px-4 py-2.5 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-hairline">
                            {sources.map((s) => (
                                <tr key={s.doc_id} className="transition hover:bg-paper">
                                    <td className="px-4 py-3 font-medium text-ink">
                                        {s.filename}
                                    </td>
                                    <td className="px-4 py-3 text-ink-muted">{s.source_type}</td>
                                    <td className="px-4 py-3">
                                        <span className="inline-flex items-center gap-1 rounded border border-hairline bg-stone px-2 py-0.5 font-mono text-[10px] text-ink-muted">
                                            <HardDrive className="h-3 w-3" />
                                            {s.storage_mode === 'inline'
                                                ? 'inline (<5MB)'
                                                : 'uri_ref'}
                                        </span>
                                    </td>
                                    <td className="px-4 py-3 font-mono text-[10px] text-ink-subtle tabular-nums">
                                        {s.content_hash.slice(0, 12)}…
                                    </td>
                                    <td className="px-4 py-3 text-right font-mono text-ink tabular-nums">
                                        {formatBytes(s.file_size_bytes)}
                                    </td>
                                    <td className="px-4 py-3 text-right">
                                        <button
                                            type="button"
                                            onClick={() =>
                                                router.post(
                                                    '/sources/gdrive/tombstone',
                                                    { doc_id: s.doc_id },
                                                    { preserveScroll: true },
                                                )
                                            }
                                            className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold text-ink-muted transition hover:bg-conflict-tint hover:text-conflict-ink"
                                            title="Atomically remove from sources, extractions, and chunks"
                                        >
                                            <Trash2 className="h-3 w-3" />
                                            Tombstone
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>
        </StudioLayout>
    );
}
