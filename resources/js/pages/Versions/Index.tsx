import { Head, router } from '@inertiajs/react';
import { CheckCircle2, Database, FolderOpen, History, Layers, RefreshCw, XCircle } from 'lucide-react';
import { useState } from 'react';
import { StudioLayout } from '../../layouts/StudioLayout';

interface LanceTableDetail {
    name: string;
    row_count: number;
    version: number;
}

interface LanceStatus {
    engine: string;
    uri: string;
    connected: boolean;
    tables: string[];
    table_count: number;
    table_details: LanceTableDetail[];
    error: string | null;
}

interface Props {
    lanceStatus: LanceStatus;
    tableVersion: number;
    docCount: number;
    chunkCount: number;
    extractionCount: number;
}

export default function VersionsIndex({
    lanceStatus,
    tableVersion,
    docCount,
    chunkCount,
    extractionCount,
}: Props) {
    const [syncing, setSyncing] = useState(false);

    const handleSync = () => {
        setSyncing(true);
        router.post(
            '/versions/sync',
            {},
            {
                preserveScroll: true,
                onFinish: () => setSyncing(false),
            },
        );
    };

    const details = lanceStatus.table_details ?? [];

    return (
        <StudioLayout
            title="Versions & LanceDB"
            subtitle="Inspect real LanceDB table snapshots, row counts, and time-travel versions."
            actions={
                <button
                    type="button"
                    onClick={handleSync}
                    disabled={syncing}
                    className="inline-flex items-center gap-2 rounded-md bg-navy px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-navy/90 disabled:opacity-60"
                >
                    <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                    {syncing ? 'Syncing…' : 'Sync to LanceDB'}
                </button>
            }
        >
            <Head title="Versions & LanceDB — LanceLens" />

            <div className="space-y-5">
                <section className="grid gap-4 md:grid-cols-4">
                    <div className="rounded-lg border border-hairline bg-paper-white p-4">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                                Engine
                            </span>
                            <Database className="h-4 w-4 text-ink-muted" />
                        </div>
                        <p className="mt-2 font-mono text-sm font-semibold text-ink">
                            {lanceStatus.engine}
                        </p>
                        <div className="mt-2">
                            {lanceStatus.connected ? (
                                <span className="inline-flex items-center gap-1 rounded-full border border-verified/20 bg-verified-tint px-2 py-0.5 text-[11px] font-medium text-verified">
                                    <CheckCircle2 className="h-3 w-3" />
                                    Connected
                                </span>
                            ) : (
                                <span className="inline-flex items-center gap-1 rounded-full border border-conflict/30 bg-conflict-tint px-2 py-0.5 text-[11px] font-medium text-conflict-ink">
                                    <XCircle className="h-3 w-3" />
                                    Disconnected
                                </span>
                            )}
                        </div>
                    </div>

                    <div className="rounded-lg border border-hairline bg-paper-white p-4">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                                Logical Version
                            </span>
                            <History className="h-4 w-4 text-ink-muted" />
                        </div>
                        <p className="mt-2 text-2xl font-semibold tabular-nums text-ink">
                            v{tableVersion}
                        </p>
                        <p className="mt-1 text-xs text-ink-muted">Workspace commit counter</p>
                    </div>

                    <div className="rounded-lg border border-hairline bg-paper-white p-4">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                                Active Tables
                            </span>
                            <Layers className="h-4 w-4 text-ink-muted" />
                        </div>
                        <p className="mt-2 text-2xl font-semibold tabular-nums text-ink">
                            {lanceStatus.table_count}
                        </p>
                        <p className="mt-1 text-xs text-ink-muted">
                            sources · extractions · chunks
                        </p>
                    </div>

                    <div className="rounded-lg border border-hairline bg-paper-white p-4">
                        <div className="flex items-center justify-between">
                            <span className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                                Workspace Rows
                            </span>
                            <FolderOpen className="h-4 w-4 text-ink-muted" />
                        </div>
                        <p className="mt-2 text-2xl font-semibold tabular-nums text-ink">
                            {docCount + extractionCount + chunkCount}
                        </p>
                        <p className="mt-1 text-xs tabular-nums text-ink-muted">
                            {docCount} docs · {extractionCount} fields · {chunkCount} chunks
                        </p>
                    </div>
                </section>

                <section className="overflow-hidden rounded-lg border border-hairline bg-paper-white">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline bg-stone px-4 py-3">
                        <div>
                            <h2 className="text-sm font-semibold text-ink">LanceDB Tables</h2>
                            <p className="font-mono text-[11px] text-ink-muted">
                                URI: {lanceStatus.uri}
                            </p>
                        </div>
                        <span className="rounded border border-hairline bg-paper px-2 py-0.5 font-mono text-[11px] tabular-nums text-ink-muted">
                            {details.length} persisted
                        </span>
                    </div>

                    {lanceStatus.error && (
                        <div className="border-b border-conflict/20 bg-conflict-tint px-4 py-2.5 text-xs text-conflict-ink">
                            {lanceStatus.error}
                        </div>
                    )}

                    {details.length === 0 ? (
                        <div className="px-6 py-10 text-center">
                            <p className="text-sm font-medium text-ink">
                                No LanceDB tables materialized yet
                            </p>
                            <p className="mt-1 text-xs text-ink-muted">
                                Click Sync to LanceDB to write real Arrow tables for sources,
                                extractions, and chunks.
                            </p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full border-collapse text-left text-sm">
                                <thead>
                                    <tr className="border-b border-hairline bg-paper text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                                        <th className="px-4 py-2.5">Table</th>
                                        <th className="px-4 py-2.5 text-right">Rows</th>
                                        <th className="px-4 py-2.5 text-right">Version</th>
                                        <th className="px-4 py-2.5 text-right">Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-hairline">
                                    {details.map((table) => (
                                        <tr key={table.name} className="hover:bg-paper/60">
                                            <td className="px-4 py-3 font-mono text-xs font-medium text-ink">
                                                {table.name}
                                            </td>
                                            <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-ink">
                                                {table.row_count}
                                            </td>
                                            <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-ink">
                                                v{table.version}
                                            </td>
                                            <td className="px-4 py-3 text-right">
                                                <span className="inline-flex items-center gap-1 rounded-full border border-verified/20 bg-verified-tint px-2 py-0.5 text-[11px] font-medium text-verified">
                                                    <CheckCircle2 className="h-3 w-3" />
                                                    Persisted
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>
            </div>
        </StudioLayout>
    );
}
