import { router } from '@inertiajs/react';
import {
    AlertCircle,
    Bell,
    Braces,
    Compass,
    CornerDownLeft,
    FolderUp,
    History,
    MessageSquareText,
    Search,
    Settings,
    Sparkles,
    Table2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

interface PaletteItem {
    href: string;
    label: string;
    description: string;
    icon: typeof Table2;
    keywords?: string;
}

const paletteItems: PaletteItem[] = [
    {
        href: '/',
        label: 'Lens Grid',
        description: 'Structured contract extraction table and spend rollups',
        icon: Table2,
        keywords: 'home grid table contracts overview',
    },
    {
        href: '/review',
        label: 'Review Queue',
        description: 'Verify low-confidence fields and resolve pricing conflicts',
        icon: AlertCircle,
        keywords: 'conflicts verify human audit queue',
    },
    {
        href: '/ask',
        label: 'Ask',
        description: 'Query contracts with grounded citations and search hits',
        icon: MessageSquareText,
        keywords: 'chat search rag query question',
    },
    {
        href: '/schema',
        label: 'Schema Studio',
        description: 'Inspect and configure structured extraction fields',
        icon: Braces,
        keywords: 'columns fields types extraction studio',
    },
    {
        href: '/alerts',
        label: 'Alerts',
        description: 'Deterministic zero-LLM rules and renewal exposure monitors',
        icon: Bell,
        keywords: 'rules monitors policy risk liability renewal',
    },
    {
        href: '/playbooks',
        label: 'Playbooks',
        description: 'One-click anomaly checks, compare matrix, and executive brief',
        icon: Sparkles,
        keywords: 'workflows compare anomalies brief',
    },
    {
        href: '/sources',
        label: 'Sources',
        description: 'Manage indexed PDFs, Drive sync, and inline uploads',
        icon: FolderUp,
        keywords: 'upload ingest files documents drive',
    },
    {
        href: '/versions',
        label: 'Versions & LanceDB',
        description: 'Inspect Arrow table snapshots and sync LanceDB',
        icon: History,
        keywords: 'time travel snapshots arrow lance sync versions',
    },
    {
        href: '/onboarding',
        label: 'Setup Walkthrough',
        description: 'Guided setup for keys, document sources, and first extraction',
        icon: Compass,
        keywords: 'onboarding walkthrough setup wizard guide start',
    },
    {
        href: '/settings',
        label: 'Models & Keys',
        description: 'Configure local AI providers, privacy mode, and thresholds',
        icon: Settings,
        keywords: 'config api keys ollama landbase privacy',
    },
];

interface CommandPaletteProps {
    open: boolean;
    onClose: () => void;
}

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
    const [query, setQuery] = useState('');
    const [activeIndex, setActiveIndex] = useState(0);
    const inputRef = useRef<HTMLInputElement>(null);

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) return paletteItems;
        return paletteItems.filter((item) => {
            const haystack = `${item.label} ${item.description} ${item.href} ${item.keywords ?? ''}`.toLowerCase();
            return haystack.includes(q);
        });
    }, [query]);

    useEffect(() => {
        if (!open) return;
        setQuery('');
        setActiveIndex(0);
        const id = window.requestAnimationFrame(() => inputRef.current?.focus());
        return () => window.cancelAnimationFrame(id);
    }, [open]);

    useEffect(() => {
        setActiveIndex(0);
    }, [query]);

    useEffect(() => {
        if (!open) return;

        function handleKeyDown(e: KeyboardEvent) {
            if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
            } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIndex((prev) => (filtered.length === 0 ? 0 : (prev + 1) % filtered.length));
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIndex((prev) =>
                    filtered.length === 0 ? 0 : (prev - 1 + filtered.length) % filtered.length,
                );
            } else if (e.key === 'Enter' && filtered[activeIndex]) {
                e.preventDefault();
                const target = filtered[activeIndex];
                onClose();
                router.visit(target.href);
            }
        }

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [open, filtered, activeIndex, onClose]);

    if (!open) return null;

    return (
        <div
            className="fixed inset-0 z-50 flex items-start justify-center bg-ink/30 px-4 pt-[14vh] backdrop-blur-[1px]"
            onMouseDown={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
            role="dialog"
            aria-modal="true"
            aria-label="Command palette"
        >
            <div className="w-full max-w-lg overflow-hidden rounded-lg border border-hairline bg-paper-white shadow-xl">
                <div className="flex items-center gap-2.5 border-b border-hairline px-4 py-3">
                    <Search className="h-4 w-4 shrink-0 text-ink-subtle" />
                    <input
                        ref={inputRef}
                        type="text"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Jump to a page..."
                        className="w-full bg-transparent text-sm text-ink placeholder:text-ink-subtle focus:outline-none"
                    />
                    <kbd className="rounded-sm border border-hairline bg-stone px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink-muted">
                        esc
                    </kbd>
                </div>

                <div className="max-h-80 overflow-y-auto p-2">
                    {filtered.length === 0 ? (
                        <div className="px-3 py-8 text-center text-xs text-ink-subtle">
                            No matching pages for &ldquo;{query}&rdquo;
                        </div>
                    ) : (
                        filtered.map((item, idx) => {
                            const Icon = item.icon;
                            const isActive = idx === activeIndex;
                            return (
                                <button
                                    key={item.href}
                                    type="button"
                                    onMouseEnter={() => setActiveIndex(idx)}
                                    onClick={() => {
                                        onClose();
                                        router.visit(item.href);
                                    }}
                                    className={`relative flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left transition-colors duration-100 ${
                                        isActive
                                            ? 'bg-stone text-ink before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:rounded-r before:bg-navy'
                                            : 'text-ink-muted hover:bg-stone/60 hover:text-ink'
                                    }`}
                                >
                                    <div
                                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded border ${
                                            isActive
                                                ? 'border-hairline bg-paper-white text-navy'
                                                : 'border-hairline bg-stone text-ink-subtle'
                                        }`}
                                    >
                                        <Icon className="h-4 w-4" />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-2">
                                            <span
                                                className={`truncate text-sm ${
                                                    isActive ? 'font-semibold text-ink' : 'font-medium'
                                                }`}
                                            >
                                                {item.label}
                                            </span>
                                            <span className="font-mono text-[10px] text-ink-subtle">
                                                {item.href}
                                            </span>
                                        </div>
                                        <div className="truncate text-xs text-ink-subtle">
                                            {item.description}
                                        </div>
                                    </div>
                                    {isActive && (
                                        <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-navy" />
                                    )}
                                </button>
                            );
                        })
                    )}
                </div>

                <div className="flex items-center justify-between border-t border-hairline bg-stone px-4 py-2 text-[11px] text-ink-muted">
                    <div className="flex items-center gap-3">
                        <span className="inline-flex items-center gap-1">
                            <kbd className="rounded-sm border border-hairline bg-paper-white px-1 py-0.5 font-mono text-[10px] text-ink-muted">
                                ↑↓
                            </kbd>
                            Navigate
                        </span>
                        <span className="inline-flex items-center gap-1">
                            <kbd className="rounded-sm border border-hairline bg-paper-white px-1 py-0.5 font-mono text-[10px] text-ink-muted">
                                ↵
                            </kbd>
                            Open
                        </span>
                    </div>
                    <span className="font-mono text-[10px] text-ink-subtle">LanceLens</span>
                </div>
            </div>
        </div>
    );
}
