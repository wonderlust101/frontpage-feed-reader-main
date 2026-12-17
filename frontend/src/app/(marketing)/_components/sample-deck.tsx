'use client';

// The sample's sheets (drawn on the server) and the buttons between them. Wide, one sheet sits on blank ones; at 760px
// and below they sit in a scroll-snap row a finger can swipe. The sheets are a picture: buttons and live line carry it.

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';

export interface DeckView {
    key: string;
    name: string;
    // The live line once this view comes to the front.
    summary: string;
}

interface SampleDeckProps {
    views: DeckView[];
    // One sheet per view, in the same order.
    sheets: ReactNode[];
}

// A sheet counts as the one in view once 60% of it shows in the row.
const IN_VIEW = 0.6;

export function SampleDeck({ views, sheets }: SampleDeckProps) {
    const [index, setIndex] = useState(0);
    // Silent until the visitor moves, so the sample isn't read out as the page loads.
    const [hasMoved, setHasMoved] = useState(false);
    // The index for the row's observer, which outlives renders.
    const indexRef = useRef(0);
    const rowRef = useRef<HTMLDivElement>(null);
    // While a button's scroll is under way, the sheets it passes don't count.
    const scrollTargetRef = useRef<number | null>(null);
    const count = views.length;
    const previous = (index - 1 + count) % count;
    const next = (index + 1) % count;
    // Every index is taken modulo the count, so each lookup finds a view.
    const [current, before, after] = [views[index]!, views[previous]!, views[next]!];

    function show(target: number) {
        indexRef.current = target;
        setIndex(target);
        setHasMoved(true);

        const row = rowRef.current;
        const sheet = row?.children[0]?.children[target];

        // Only the narrow row scrolls; wide, the sheets are stacked and CSS brings the front one up.
        if (!row || !(sheet instanceof HTMLElement) || row.scrollWidth <= row.clientWidth)
            return;

        scrollTargetRef.current = target;

        const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

        // Lands on the sheet's snap point, the row's scroll padding included.
        sheet.scrollIntoView({ inline: 'start', block: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
    }

    useEffect(() => {
        const row = rowRef.current;
        const list = row?.children[0];

        if (!row || !list)
            return;

        const sheets = [...list.children];
        const observer = new IntersectionObserver(
            (entries) => {
                if (row.scrollWidth <= row.clientWidth)
                    return;

                const shown = entries.find((entry) => entry.intersectionRatio >= IN_VIEW);
                const shownIndex = shown ? sheets.indexOf(shown.target) : -1;

                if (shownIndex < 0)
                    return;

                if (scrollTargetRef.current !== null && shownIndex !== scrollTargetRef.current)
                    return;

                scrollTargetRef.current = null;

                if (shownIndex === indexRef.current)
                    return;

                indexRef.current = shownIndex;
                setIndex(shownIndex);
                setHasMoved(true);
            },
            { root: row, threshold: IN_VIEW },
        );

        sheets.forEach((sheet) => observer.observe(sheet));

        // A button's scroll is over once the row settles, or once a finger takes the row over.
        const release = () => {
            scrollTargetRef.current = null;
        };

        row.addEventListener('scrollend', release);
        row.addEventListener('touchstart', release, { passive: true });

        return () => {
            observer.disconnect();
            row.removeEventListener('scrollend', release);
            row.removeEventListener('touchstart', release);
        };
    }, []);

    return (
        <div className="landing-deck" data-view={current.key}>
            {/* Focusable only by script: browsers would otherwise make a scroller with nothing focusable inside a Tab stop. */}
            <div ref={rowRef} className="landing-deck-row" tabIndex={-1}>
                <ul aria-hidden="true" inert className="landing-deck-sheets">
                    {views.map((view, viewIndex) => (
                        <li key={view.key} data-place={(viewIndex - index + count) % count}>
                            {sheets[viewIndex]}
                        </li>
                    ))}
                </ul>
            </div>
            <div className="landing-deck-nav">
                <button type="button" className="landing-deck-button" aria-label={`Previous: ${before.name}`} onClick={() => show(previous)}>
                    <Icon name="back" />
                    {before.name}
                </button>
                <span aria-hidden="true" className="landing-deck-dots">
                    {views.map((view, viewIndex) => (
                        <i key={view.key} data-current={viewIndex === index || undefined} />
                    ))}
                </span>
                <button type="button" className="landing-deck-button" aria-label={`Next: ${after.name}`} onClick={() => show(next)}>
                    {after.name}
                    <Icon name="forward" />
                </button>
            </div>
            <p className="sr-only" aria-live="polite">
                {hasMoved ? current.summary : ''}
            </p>
        </div>
    );
}
