'use client';

// The sample's sheets (drawn on the server) and the ways between them. Wide, one sheet sits on blank ones, under its tabs;
// up to 760px they are a scroll-snap row a finger swipes, over two buttons. The sheets are a picture: the rest carries it.

import { useEffect, useRef, useState, type MouseEvent, type ReactNode, type RefObject } from 'react';
import { Icon } from '@/components/ui/icon';
import { isMotionReduced } from '@/lib/preferences/reduced-motion';
import { useFitSheet } from '../_hooks/use-fit-sheet';

export interface DeckView {
    key: string;
    name: string;
    // Its tab's colour and icon.
    field: string;
    icon: ReactNode;
    // The live line once this view comes to the front.
    summary: string;
    // The view each of its stories opens, by key; null for a story that is on no other.
    opens: (string | null)[];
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
    // The index for the row's observer, which outlives renders.
    const indexRef = useRef(0);
    const deckRef = useRef<HTMLDivElement>(null);
    const rowRef = useRef<HTMLDivElement>(null);
    const backRef = useRef<HTMLButtonElement>(null);
    const onRef = useRef<HTMLButtonElement>(null);
    // While a button's scroll is under way, the sheets it passes don't count.
    const scrollTargetRef = useRef<number | null>(null);
    const count = views.length;
    const previous = (index - 1 + count) % count;
    const next = (index + 1) % count;
    // Every index is taken modulo the count, so each lookup finds a view.
    const [current, before, after] = [views[index]!, views[previous]!, views[next]!];

    useFitSheet(deckRef);

    // Scrolls the narrow row alone (scrollIntoView would scroll the page too, moving the button under the finger) to a
    // sheet's snap point: its start, less the row's scroll padding. Wide, the sheets are stacked and CSS brings the
    // front one up, so there is nothing to scroll.
    function scrollRowTo(target: number, behavior: ScrollBehavior) {
        const row = rowRef.current;
        const sheet = row?.children[0]?.children[target];

        if (!row || !(sheet instanceof HTMLElement) || row.scrollWidth <= row.clientWidth)
            return;

        const snapOffset = parseFloat(getComputedStyle(row).scrollPaddingInlineStart) || 0;
        const left = row.scrollLeft + sheet.getBoundingClientRect().left - row.getBoundingClientRect().left - snapOffset;

        if (Math.abs(left - row.scrollLeft) < 1)
            return;

        scrollTargetRef.current = target;
        row.scrollTo({ left, behavior });
    }

    function show(target: number) {
        indexRef.current = target;
        setIndex(target);
        scrollRowTo(target, isMotionReduced() ? 'auto' : 'smooth');
    }

    // A story opens another page that has it, the rest of the paper turns to the next. The sheets are inert, so a click says
    // only where it was.
    function flip({ clientX, clientY }: MouseEvent) {
        const stories = [...(rowRef.current?.querySelectorAll('[data-place="0"] .article-row') ?? [])];
        const story = stories.findIndex((element) => {
            const { left, right, top, bottom } = element.getBoundingClientRect();

            return clientX >= left && clientX < right && clientY >= top && clientY < bottom;
        });
        const target = views.findIndex((view) => view.key === current.opens[story]);

        show(target < 0 ? next : target);
    }

    // At either end that way's button goes, and the focus to the other.
    function step(target: number, other: RefObject<HTMLButtonElement | null>) {
        show(target);

        if (target === 0 || target === count - 1)
            other.current?.focus({ preventScroll: true });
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

        // When the row turns into a scroller (a phone turned upright, a window zoomed), it starts on the first sheet;
        // bring it to the one the band, dots and buttons describe.
        const resizer = new ResizeObserver(() => scrollRowTo(indexRef.current, 'auto'));

        resizer.observe(row);

        return () => {
            resizer.disconnect();
            observer.disconnect();
            row.removeEventListener('scrollend', release);
            row.removeEventListener('touchstart', release);
        };
    }, []);

    return (
        <div ref={deckRef} className="landing-deck" data-view={current.key}>
            <div role="group" aria-label="Sample pages" className="landing-deck-tabs">
                {views.map((view, viewIndex) => (
                    <button key={view.key} type="button" className="landing-deck-tab" aria-pressed={viewIndex === index} style={{ background: view.field }} onClick={() => show(viewIndex)}>
                        {view.icon}
                        {view.name}
                    </button>
                ))}
            </div>
            {/* Focusable only by script: browsers would otherwise make a scroller with nothing focusable inside a Tab stop. */}
            {/* A click on the sheets is a shortcut: the tabs and buttons are the way for a keyboard and a screen reader. */}
            <div ref={rowRef} className="landing-deck-row" tabIndex={-1} onClick={flip}>
                <ul aria-hidden="true" inert className="landing-deck-sheets">
                    {views.map((view, viewIndex) => (
                        <li key={view.key} data-place={(viewIndex - index + count) % count}>
                            {sheets[viewIndex]}
                        </li>
                    ))}
                </ul>
            </div>
            <div className="landing-deck-nav">
                <button ref={backRef} type="button" disabled={index === 0} className="landing-deck-button" aria-label={`Previous: ${before.name}`} onClick={() => step(previous, onRef)}>
                    <Icon name="back" />
                    <ViewNames views={views} shown={before.key} />
                </button>
                <span aria-hidden="true" className="landing-deck-dots">
                    {views.map((view, viewIndex) => (
                        <i key={view.key} data-current={viewIndex === index || undefined} />
                    ))}
                </span>
                <button ref={onRef} type="button" disabled={index === count - 1} className="landing-deck-button" aria-label={`Next: ${after.name}`} onClick={() => step(next, backRef)}>
                    <ViewNames views={views} shown={after.key} />
                    <Icon name="forward" />
                </button>
            </div>
            {/* Says what the front sheet shows; a live region's first content isn't read out on load, only each change. */}
            <p className="sr-only" aria-live="polite">
                {current.summary}
            </p>
        </div>
    );
}

// Every view's name in one cell, only the one meant shown, so a button keeps the longest name's width as the views change.
function ViewNames({ views, shown }: { views: DeckView[]; shown: string }) {
    return (
        <span className="grid *:[grid-area:1/1]">
            {views.map((view) => (
                <span key={view.key} className={view.key === shown ? '' : 'invisible'}>
                    {view.name}
                </span>
            ))}
        </span>
    );
}
