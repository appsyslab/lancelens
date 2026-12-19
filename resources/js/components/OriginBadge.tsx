import { AlertCircle, CheckCircle2, Code2, PencilLine, Sparkles } from 'lucide-react';
import type { ExtractionOrigin, ReviewStatus } from '../types/lancelens';

interface OriginBadgeProps {
    origin: ExtractionOrigin;
    confidence?: number;
    reviewStatus?: ReviewStatus;
}

export function OriginBadge({ origin, confidence, reviewStatus }: OriginBadgeProps) {
    if (reviewStatus === 'overridden') {
        return (
            <span className="inline-flex items-center gap-1 rounded border border-override/20 bg-override-tint px-2 py-0.5 text-[11px] font-semibold text-override whitespace-nowrap">
                <PencilLine className="h-3 w-3 shrink-0" />
                Overridden
            </span>
        );
    }

    if (origin === 'human_verified') {
        return (
            <span className="inline-flex items-center gap-1 rounded border border-verified/20 bg-verified-tint px-2 py-0.5 text-[11px] font-semibold text-verified whitespace-nowrap">
                <CheckCircle2 className="h-3 w-3 shrink-0" />
                Verified
            </span>
        );
    }

    if (origin === 'landmark1') {
        const pct = confidence !== undefined ? Math.round(confidence * 100) : null;
        const needsReview =
            reviewStatus === 'needs_review' || (confidence !== undefined && confidence < 0.85);
        return (
            <span
                className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
                    needsReview
                        ? 'border-review/25 bg-review-tint text-review'
                        : 'border-verified/20 bg-verified-tint text-verified'
                }`}
            >
                {needsReview ? (
                    <AlertCircle className="h-3 w-3 shrink-0" />
                ) : (
                    <Sparkles className="h-3 w-3 shrink-0" />
                )}
                <span>Landmark-1</span>
                {pct !== null && (
                    <span className="font-mono text-[11px] font-medium tabular-nums">
                        {pct}%
                    </span>
                )}
            </span>
        );
    }

    return (
        <span className="inline-flex items-center gap-1 rounded border border-hairline bg-stone-container px-2 py-0.5 text-[11px] font-medium text-ink-muted whitespace-nowrap">
            <Code2 className="h-3 w-3 shrink-0" />
            Deterministic
        </span>
    );
}
