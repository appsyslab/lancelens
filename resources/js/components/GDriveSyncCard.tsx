import { router } from '@inertiajs/react';
import { Cloud, FolderGit2, RefreshCw } from 'lucide-react';
import { useState } from 'react';

export interface GDriveSyncCardProps {
    connected: boolean;
    folder: string;
    tableVersion?: number;
    cursor?: string;
}

const EXPORT_MAPPINGS = [
    { source: 'Docs', target: 'PDF' },
    { source: 'Sheets', target: 'CSV' },
    { source: 'Slides', target: 'DOCX' },
];

export function GDriveSyncCard({
    connected,
    folder,
    tableVersion,
    cursor,
}: GDriveSyncCardProps) {
    const [syncing, setSyncing] = useState(false);

    const resolvedCursor =
        cursor ?? (tableVersion !== undefined ? `drive-changes-v${tableVersion}` : 'drive-changes');

    const triggerSync = () => {
        if (!connected || syncing) return;
        setSyncing(true);
        router.post(
            '/sources/gdrive/sync',
            {},
            {
                preserveScroll: true,
                onFinish: () => setSyncing(false),
            },
        );
    };

    return (
        <div className="overflow-hidden rounded-md border border-hairline bg-paper-white">
            <div className="flex items-center justify-between gap-3 border-b border-hairline bg-stone px-5 py-3">
                <div className="flex items-center gap-2 font-display text-sm font-semibold text-ink">
                    <Cloud className="h-4 w-4 text-verified" />
                    Google Drive connector
                </div>
                <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        connected
                            ? 'bg-verified-tint text-verified'
                            : 'bg-paper-white text-ink-muted ring-1 ring-hairline'
                    }`}
                >
                    <span
                        className={`h-1.5 w-1.5 rounded-full ${
                            connected ? 'bg-verified' : 'bg-ink-subtle'
                        }`}
                    />
                    {connected ? 'Connected' : 'Disconnected'}
                </span>
            </div>

            <div className="p-5">
                <p className="text-xs text-ink-muted">
                    Incremental Changes API sync with SHA-256 deduplication and atomic delete
                    tombstones.
                </p>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded border border-hairline bg-paper px-3 py-2 font-mono text-[11px] text-ink-muted">
                    <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
                        <FolderGit2 className="h-3.5 w-3.5 shrink-0 text-ink-subtle" />
                        <span className="truncate">{folder}</span>
                    </span>
                    <span className="shrink-0 rounded bg-verified-tint px-1.5 py-0.5 text-[10px] font-semibold text-verified">
                        {resolvedCursor}
                    </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    {EXPORT_MAPPINGS.map((mapping) => (
                        <span
                            key={mapping.source}
                            className="inline-flex items-center rounded border border-hairline bg-stone px-2 py-0.5 font-mono text-[10px] text-ink-muted"
                        >
                            {mapping.source}→{mapping.target}
                        </span>
                    ))}
                </div>

                <div className="mt-4">
                    <button
                        type="button"
                        onClick={triggerSync}
                        disabled={!connected || syncing}
                        className="inline-flex items-center gap-1.5 rounded-md bg-navy px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-navy-hover disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                        {syncing ? 'Syncing...' : 'Sync Now'}
                    </button>
                </div>
            </div>
        </div>
    );
}
