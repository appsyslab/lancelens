import { Link, usePage } from '@inertiajs/react';
import { ArrowRight, Calculator, Check, Layers, Lock, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import type { ReactNode } from 'react';
import type { SharedProps } from '../types/lancelens';

export type OnboardingStep = 1 | 2 | 3;

interface WalkthroughStepMeta {
    step: OnboardingStep;
    title: string;
    shortTitle: string;
    rationaleTitle: string;
    rationaleBody: string;
}

const WALKTHROUGH_STEPS: WalkthroughStepMeta[] = [
    {
        step: 1,
        title: 'AI Engine Setup',
        shortTitle: 'AI Engine & Privacy',
        rationaleTitle: 'Deterministic First',
        rationaleBody:
            'File hashing, Level 1 parsing, math, and filtering run in pure Rust with zero LLMs. Choose whether semantic extraction stays 100% local or uses your Landbase Landmark-1 key.',
    },
    {
        step: 2,
        title: 'Template or Single Doc',
        shortTitle: 'Template or Single Doc',
        rationaleTitle: 'Two Ways to Start',
        rationaleBody:
            'Pick a battle-tested extraction template to populate typed columns immediately, or inspect a single document to draft custom fields from its real structure.',
    },
    {
        step: 3,
        title: 'Schema & Corpus Run',
        shortTitle: 'Schema & Corpus Run',
        rationaleTitle: 'Dry-Run Before Spend',
        rationaleBody:
            'SHA-256 deduplication runs deterministically first. You always see exact token counts and projected USD cost before Landmark-1 touches your corpus.',
    },
];

interface WalkthroughLayoutProps {
    activeStep: OnboardingStep;
    onSelectStep?: (step: OnboardingStep) => void;
    workspaceName?: string;
    privacyMode?: string;
    footerLabel?: string;
    footerValue?: string;
    children: ReactNode;
}

export function WalkthroughLayout({
    activeStep,
    onSelectStep,
    workspaceName = 'New Tenant Walkthrough',
    privacyMode,
    footerLabel = 'Engine',
    footerValue = 'Laravel Rust · LanceDB',
    children,
}: WalkthroughLayoutProps) {
    const page = usePage<SharedProps>();
    const effectivePrivacy = privacyMode ?? page.props.privacyMode ?? 'local_only';
    const isLocal = effectivePrivacy === 'local_only';
    const currentMeta = WALKTHROUGH_STEPS.find((item) => item.step === activeStep) ?? WALKTHROUGH_STEPS[0];

    const RationaleIcon = activeStep === 1 ? ShieldCheck : activeStep === 2 ? SlidersHorizontal : Calculator;

    return (
        <div className="flex min-h-screen bg-paper text-ink">
            {/* Left Walkthrough Rail (300px) */}
            <aside className="sticky top-0 flex h-screen w-[300px] shrink-0 flex-col justify-between border-r border-hairline bg-stone p-6">
                <div className="flex flex-col gap-8">
                    {/* Brand */}
                    <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 items-center justify-center rounded bg-navy text-white">
                            <Layers className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                            <div className="font-display text-sm font-semibold tracking-tight text-ink">LanceLens</div>
                            <div className="truncate text-xs text-ink-muted">{workspaceName}</div>
                        </div>
                    </div>

                    {/* Step Progress List */}
                    <nav aria-label="Onboarding steps" className="flex flex-col gap-1">
                        {WALKTHROUGH_STEPS.map((item) => {
                            const isComplete = item.step < activeStep;
                            const isActive = item.step === activeStep;
                            const clickable = Boolean(onSelectStep);

                            const rowClasses = isActive
                                ? 'bg-paper-white border border-hairline text-ink'
                                : isComplete
                                  ? 'border border-transparent text-verified hover:bg-stone-container/60'
                                  : 'border border-transparent text-ink-muted hover:bg-stone-container/60';

                            const content = (
                                <>
                                    {isComplete ? (
                                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-verified-tint text-verified">
                                            <Check className="h-3 w-3 stroke-[2.5]" />
                                        </span>
                                    ) : isActive ? (
                                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-navy text-xs font-semibold text-white tabular-nums">
                                            {item.step}
                                        </span>
                                    ) : (
                                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-hairline text-xs font-semibold text-ink-muted tabular-nums">
                                            {item.step}
                                        </span>
                                    )}
                                    <span
                                        className={
                                            isActive ? 'text-[13px] font-semibold text-ink' : 'text-sm font-normal'
                                        }
                                    >
                                        {item.title}
                                    </span>
                                </>
                            );

                            if (clickable) {
                                return (
                                    <button
                                        key={item.step}
                                        type="button"
                                        onClick={() => onSelectStep?.(item.step)}
                                        className={`flex w-full cursor-pointer items-center gap-3 rounded px-3 py-2 text-left transition-colors duration-100 ${rowClasses}`}
                                    >
                                        {content}
                                    </button>
                                );
                            }

                            return (
                                <div
                                    key={item.step}
                                    className={`flex items-center gap-3 rounded px-3 py-2 ${rowClasses}`}
                                >
                                    {content}
                                </div>
                            );
                        })}
                    </nav>

                    {/* Step Rationale Callout */}
                    <div className="flex flex-col gap-2 rounded-md border border-hairline bg-stone-container p-4">
                        <div className="flex items-center gap-1.5 text-ink">
                            <RationaleIcon
                                className={`h-4 w-4 shrink-0 ${activeStep === 3 ? 'text-review' : 'text-navy'}`}
                            />
                            <span className="text-[13px] font-semibold">{currentMeta.rationaleTitle}</span>
                        </div>
                        <p className="text-xs leading-[18px] text-ink-muted">{currentMeta.rationaleBody}</p>
                    </div>

                    {/* Privacy Status Pill */}
                    <div className="flex flex-col gap-2">
                        <span className="text-[11px] font-semibold tracking-wider text-ink-subtle uppercase">
                            Privacy posture
                        </span>
                        <div
                            className={`inline-flex w-fit items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                                isLocal ? 'bg-verified-tint text-verified' : 'bg-review-tint text-review'
                            }`}
                        >
                            <Lock className="h-3 w-3 shrink-0" />
                            <span>{isLocal ? '100% Local · Zero Egress' : 'Landbase Landmark-1 · BYOK'}</span>
                        </div>
                    </div>
                </div>

                {/* Rail Footer */}
                <div className="flex flex-col gap-3 border-t border-hairline pt-4">
                    <Link
                        href="/"
                        className="inline-flex items-center justify-between rounded px-2 py-1.5 text-xs font-medium text-ink-muted transition-colors duration-100 hover:bg-stone-container hover:text-ink"
                    >
                        <span>Skip to Lens Grid</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                    <div className="flex items-center justify-between px-2">
                        <span className="text-xs text-ink-subtle">{footerLabel}</span>
                        <span className="font-mono text-xs font-medium text-ink-muted">{footerValue}</span>
                    </div>
                </div>
            </aside>

            {/* Main Interactive Stage */}
            <div className="flex min-w-0 flex-1 flex-col">
                <header className="sticky top-0 z-10 flex h-14 items-center justify-between border-b border-hairline bg-paper-white px-8">
                    <div className="flex items-center gap-3 text-sm">
                        <span className="text-[13px] font-semibold text-ink tabular-nums">Step {activeStep} of 3</span>
                        <span className="text-hairline">/</span>
                        <span className="text-ink-muted">{currentMeta.shortTitle}</span>
                    </div>
                    <Link
                        href="/"
                        className="text-xs font-medium text-ink-muted transition-colors duration-100 hover:text-navy"
                    >
                        Skip to Lens Grid
                    </Link>
                </header>

                <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col p-8">{children}</main>
            </div>
        </div>
    );
}
