import { router } from '@inertiajs/react';
import { Cpu, Layers, Sparkles } from 'lucide-react';
import { useState } from 'react';

export interface VectorIndexCardProps {
    provider: string;
    chunkCount: number;
    cachedCount?: number;
}

const LIVE_DENSE_PROVIDERS = new Set(['local_ollama', 'openai', 'voyage']);

export function VectorIndexCard({ provider, chunkCount, cachedCount }: VectorIndexCardProps) {
    const [building, setBuilding] = useState(false);

    const isLiveProvider = LIVE_DENSE_PROVIDERS.has(provider);
    const resolvedCached = cachedCount ?? 0;

    const triggerBackfill = () => {
        if (building || chunkCount === 0) return;
        setBuilding(true);
        router.post(
            '/sources/vectors/build',
            {},
            {
                preserveScroll: true,
                onFinish: () => setBuilding(false),
            },
        );
    };

    return (
        <div className="overflow-hidden rounded-md border border-hairline bg-paper-white">
            <div className="flex items-center justify-between gap-3 border-b border-hairline bg-stone px-5 py-3">
                <div className="flex items-center gap-2 font-display text-sm font-semibold text-ink">
                    <Sparkles className="h-4 w-4 text-verified" />
                    Dense vector index
                </div>
                <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                        isLiveProvider
                            ? 'bg-verified-tint text-verified'
                            : 'border border-hairline bg-paper-white text-ink-muted'
                    }`}
                >
                    <span
                        className={`h-1.5 w-1.5 rounded-full ${
                            isLiveProvider ? 'bg-verified' : 'bg-ink-subtle'
                        }`}
                    />
                    {provider || 'lexical_hash_fallback'}
                </span>
            </div>

            <div className="p-5">
                <p className="text-xs text-ink-muted">
                    Backfill chunk embeddings into persistent cache for hybrid cosine similarity in{' '}
                    <span className="font-mono text-ink">/ask</span>. Falls back cleanly to 64-dim
                    trigram hashing when no live provider is reachable.
                </p>

                <div className="mt-3 grid grid-cols-2 gap-2.5 rounded border border-hairline bg-paper px-3 py-2 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-ink-muted">
                            <Layers className="h-3.5 w-3.5 shrink-0 text-ink-subtle" />
                            Chunks
                        </span>
                        <span className="font-mono font-semibold text-ink tabular-nums">
                            {chunkCount}
                        </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-l border-hairline pl-2.5">
                        <span className="inline-flex items-center gap-1.5 text-ink-muted">
                            <Cpu className="h-3.5 w-3.5 shrink-0 text-ink-subtle" />
                            Cached
                        </span>
                        <span className="font-mono font-semibold text-ink tabular-nums">
                            {resolvedCached} / {chunkCount}
                        </span>
                    </div>
                </div>

                <div className="mt-4">
                    <button
                        type="button"
                        onClick={triggerBackfill}
                        disabled={building || chunkCount === 0}
                        className="inline-flex items-center gap-1.5 rounded-md bg-navy px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-navy-hover disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        <Sparkles className={`h-3.5 w-3.5 ${building ? 'animate-pulse' : ''}`} />
                        {building ? 'Embedding chunks...' : 'Build Vector Index'}
                    </button>
                </div>
            </div>
        </div>
    );
}
