interface HighlightedSourceProps {
    text: string;
    start: number;
    end: number;
    markClassName: string;
}

/** Positions count Unicode characters, but JavaScript strings count UTF-16 units, so an emoji would shift them. */
export function HighlightedSource({ text, start, end, markClassName }: HighlightedSourceProps) {
    const characters = Array.from(text);
    if (start >= end || end > characters.length) {
        return (
            <>
                <span className="mb-2 block text-xs text-ink-subtle italic">
                    This value has no exact position in the document.
                </span>
                {text}
            </>
        );
    }

    return (
        <>
            {characters.slice(0, start).join('')}
            <mark className={markClassName}>{characters.slice(start, end).join('')}</mark>
            {characters.slice(end).join('')}
        </>
    );
}
