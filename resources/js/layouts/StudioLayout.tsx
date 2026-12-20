import { Link, usePage } from '@inertiajs/react';
import {
    AlertCircle,
    Bell,
    Braces,
    Compass,
    Database,
    FolderUp,
    History,
    Layers,
    Lock,
    MessageSquareText,
    Settings,
    Sparkles,
    Table2,
} from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { CommandPalette } from '../components/CommandPalette';
import type { SharedProps } from '../types/lancelens';

interface StudioLayoutProps {
    children: ReactNode;
    title: string;
    subtitle?: string;
    actions?: ReactNode;
}

const navItems = [
    { href: '/', label: 'Lens Grid', icon: Table2, match: (url: string) => url === '/' },
    {
        href: '/review',
        label: 'Review Queue',
        icon: AlertCircle,
        match: (url: string) => url.startsWith('/review'),
        showBadge: true,
    },
    {
        href: '/ask',
        label: 'Ask',
        icon: MessageSquareText,
        match: (url: string) => url.startsWith('/ask'),
    },
    {
        href: '/schema',
        label: 'Schema Studio',
        icon: Braces,
        match: (url: string) => url.startsWith('/schema'),
    },
    {
        href: '/alerts',
        label: 'Alerts',
        icon: Bell,
        match: (url: string) => url.startsWith('/alerts'),
    },
    {
        href: '/playbooks',
        label: 'Playbooks',
        icon: Sparkles,
        match: (url: string) => url.startsWith('/playbooks'),
    },
    {
        href: '/sources',
        label: 'Sources',
        icon: FolderUp,
        match: (url: string) => url.startsWith('/sources'),
    },
    {
        href: '/versions',
        label: 'Versions',
        icon: History,
        match: (url: string) => url.startsWith('/versions'),
    },
    {
        href: '/settings',
        label: 'Models & Keys',
        icon: Settings,
        match: (url: string) => url.startsWith('/settings'),
    },
];

export function StudioLayout({ children, title, subtitle, actions }: StudioLayoutProps) {
    const page = usePage<SharedProps>();
    const url = page.url;
    const reviewCount = page.props.reviewCount ?? 0;
    const privacyMode = page.props.privacyMode ?? 'local_only';
    const tableVersion = page.props.tableVersion ?? 1;
    const isLocal = privacyMode === 'local_only';
    const onboardingActive = url.startsWith('/onboarding');
    const [paletteOpen, setPaletteOpen] = useState(false);

    useEffect(() => {
        function handleKeyDown(e: KeyboardEvent) {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                setPaletteOpen((prev) => !prev);
            }
        }
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);

    return (
        <div className="flex min-h-screen bg-paper text-ink">
            <aside className="sticky top-0 flex h-screen w-56 shrink-0 flex-col border-r border-hairline bg-stone">
                <div className="flex h-14 items-center gap-2.5 px-4">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-navy text-paper-white">
                        <Layers className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                        <div className="font-display text-sm font-semibold tracking-tight text-ink">
                            LanceLens
                        </div>
                        <div className="text-[11px] leading-tight text-ink-subtle">
                            Analyst workbench
                        </div>
                    </div>
                </div>

                <div className="px-3 pt-1 pb-3">
                    <div className="px-1.5 pb-1.5 text-[11px] font-medium text-ink-subtle">
                        Collection
                    </div>
                    <div className="flex items-center gap-2 rounded border border-hairline bg-paper-white px-2.5 py-2 text-xs">
                        <Database className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
                        <span className="truncate font-medium text-ink">saas_contracts</span>
                        <span className="ml-auto rounded-sm bg-stone-container px-1.5 py-0.5 font-mono text-[10px] font-medium text-ink-muted tabular-nums">
                            v{tableVersion}
                        </span>
                    </div>
                </div>

                <nav aria-label="Workspace navigation" className="flex-1 space-y-0.5 px-3 py-1">
                    {navItems.map((item) => {
                        const Icon = item.icon;
                        const active = item.match(url);
                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                aria-current={active ? 'page' : undefined}
                                className={`relative flex items-center gap-2.5 rounded px-2.5 py-2 text-[13px] transition-colors duration-100 ${
                                    active
                                        ? 'border border-hairline bg-paper-white font-semibold text-navy before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:rounded-r before:bg-navy'
                                        : 'border border-transparent font-normal text-ink-muted hover:bg-stone-container hover:text-ink'
                                }`}
                            >
                                <Icon
                                    className={`h-4 w-4 shrink-0 ${
                                        active ? 'text-navy' : 'text-ink-subtle'
                                    }`}
                                />
                                <span className="truncate">{item.label}</span>
                                {item.showBadge && reviewCount > 0 && (
                                    <span className="ml-auto rounded-full bg-review-tint px-1.5 py-0.5 text-[11px] leading-none font-semibold text-review tabular-nums">
                                        {reviewCount}
                                    </span>
                                )}
                            </Link>
                        );
                    })}
                </nav>

                <div className="space-y-2 border-t border-hairline p-3">
                    <Link
                        href="/onboarding"
                        aria-current={onboardingActive ? 'page' : undefined}
                        className={`flex items-center gap-2 rounded px-2.5 py-1.5 text-xs font-medium transition-colors duration-100 ${
                            onboardingActive
                                ? 'border border-hairline bg-paper-white text-navy'
                                : 'text-ink-muted hover:bg-stone-container hover:text-ink'
                        }`}
                    >
                        <Compass className="h-3.5 w-3.5 shrink-0" />
                        <span>Onboarding</span>
                    </Link>

                    <div
                        className={`flex items-center gap-2 rounded px-2.5 py-1.5 text-xs font-medium ${
                            isLocal
                                ? 'bg-verified-tint text-verified'
                                : 'bg-override-tint text-override'
                        }`}
                    >
                        <Lock className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">
                            {isLocal ? '100% Local Mode' : 'BYOK External Key'}
                        </span>
                    </div>
                </div>
            </aside>

            <div className="flex min-w-0 flex-1 flex-col bg-paper">
                <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-4 border-b border-hairline bg-paper-white px-6">
                    <div className="min-w-0">
                        <h1 className="truncate font-display text-[17px] leading-tight font-semibold tracking-tight text-ink">
                            {title}
                        </h1>
                        {subtitle && (
                            <p className="truncate text-xs text-ink-muted">{subtitle}</p>
                        )}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                        {actions}
                        <button
                            type="button"
                            onClick={() => setPaletteOpen(true)}
                            className="hidden items-center gap-1 rounded border border-hairline bg-stone px-2.5 py-1 font-mono text-[11px] font-medium text-ink-muted transition-colors duration-100 hover:bg-stone-container hover:text-ink sm:inline-flex"
                            aria-label="Open command palette"
                        >
                            ⌘K
                        </button>
                    </div>
                </header>

                <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-6">{children}</main>
            </div>

            <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
        </div>
    );
}
