'use client';

// The reader's two overlay bars, which take no layout space: from lg, a slim bar docked under the header once the title
// scrolls away; below lg, ← Back · ↑ Newer · ↓ Older in the header's place on a scroll up, over a 3px progress line.

import type { ItemNeighbour } from '@frontpage/shared';
import type { Route } from 'next';
import Link from 'next/link';
import { useEffect, useState, type FocusEvent, type ReactNode, type RefObject } from 'react';
import { Icon } from '@/components/ui/icon';
import { useReadingDirection } from '../_hooks/use-reading-direction';
import { isPlainClick } from '../_lib/plain-click';
import { READER_FRAME_X } from '../_lib/reader-frame';

interface ReaderBarsProps {
    // The article's title, watched: the docked bar shows once it has scrolled away.
    titleRef: RefObject<HTMLElement | null>;
    // The docked bar's start (Back and the trail) and the phone bar's Back, both with Back's history rule.
    backRow: ReactNode;
    back: ReactNode;
    title: string;
    newer: ItemNeighbour | null;
    older: ItemNeighbour | null;
    hrefFor: (id: string) => Route;
    // A step to a neighbour in this tab, before the link navigates.
    onStep: (id: string) => void;
}

interface StepProps {
    neighbour: ItemNeighbour | null;
    direction: 'newer' | 'older';
    hrefFor: (id: string) => Route;
    onStep: (id: string) => void;
}

// Under the lg header (4rem); hidden, it fades out and, being inert, is out of the keyboard's reach.
const DOCK_SHOWN = 'visible opacity-100';
const DOCK_HIDDEN = 'invisible opacity-0';
// The phone bar's place: gone at the top (the header shows), only its progress line while reading down (all of it gone
// where the browser can't fill the line, so no bare edge is left showing), all of it up.
const PHONE_PLACE = {
    top: '-translate-y-full',
    down: 'translate-y-[calc(-100%+3px)] not-supports-[animation-timeline:scroll()]:-translate-y-full',
    up: 'translate-y-0',
};
const PHONE_BUTTON = 'flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-control px-2.5 text-ui font-semibold';

export function ReaderBars({ titleRef, backRow, back, title, newer, older, hrefFor, onStep }: ReaderBarsProps) {
    const direction = useReadingDirection();
    const [titleAway, setTitleAway] = useState(false);
    // A bar holding focus stays shown (as the header does), so a scroll never turns it inert under the keyboard.
    const [focusedBar, setFocusedBar] = useState<'dock' | 'phone' | null>(null);
    const dockShown = titleAway || focusedBar === 'dock';
    const phonePlace = focusedBar === 'phone' ? 'up' : direction;
    const leave = (event: FocusEvent<HTMLElement>) => !event.currentTarget.contains(event.relatedTarget) && setFocusedBar(null);

    // Marks <html> while the reader is shown, for the scroll padding in the CSS: a reader Next keeps hidden runs this cleanup.
    useEffect(() => {
        document.documentElement.dataset.readerDock = '';

        return () => {
            delete document.documentElement.dataset.readerDock;
        };
    }, []);

    // The header covers the top 4rem, so a title under it counts as gone.
    useEffect(() => {
        const heading = titleRef.current;

        if (!heading)
            return;

        const observer = new IntersectionObserver(([entry]) => setTitleAway(entry ? !entry.isIntersecting : false), { rootMargin: '-64px 0px 0px 0px' });

        observer.observe(heading);

        return () => observer.disconnect();
    }, [titleRef]);

    function backToTop() {
        window.scrollTo({ top: 0 });
        titleRef.current?.focus({ preventScroll: true });
    }

    return (
        <>
            <nav
                aria-label="Article bar"
                inert={!dockShown}
                onFocus={() => setFocusedBar('dock')}
                onBlur={leave}
                className={`reader-dock fixed inset-x-0 top-16 z-10 overflow-hidden bg-workspace transition-[opacity,visibility] duration-150 max-lg:hidden lg:left-sidebar lg:sidebar-collapsed:left-0 ${dockShown ? DOCK_SHOWN : DOCK_HIDDEN}`}
            >
                {/* On the reader page's frame, so Back sits exactly where the page's own Back row does. */}
                <div className="border-b border-edge">
                    <div className={`${READER_FRAME_X} flex h-13 items-center gap-1.5`}>
                        {backRow}
                        {/* The Trail's own separator and spacing (gap 1.5 + 0.5 = its gap-x-2), so the title reads as its last crumb. */}
                        <span aria-hidden="true" className="mx-0.5 text-ink-2">
                            /
                        </span>
                        <TopButton title={title} onClick={backToTop} className="text-left" />
                        {/* The steps the margin offers, for widths where it is folded away; the phone bar's buttons. */}
                        <div className="-mr-2.5 flex flex-none items-center gap-0.5 pl-2">
                            <StepButton neighbour={newer} direction="newer" hrefFor={hrefFor} onStep={onStep} />
                            <StepButton neighbour={older} direction="older" hrefFor={hrefFor} onStep={onStep} />
                        </div>
                    </div>
                </div>
                <ReadingProgress />
            </nav>
            <div className={`fixed inset-x-0 top-0 z-30 transition-[translate] duration-200 ease-out lg:hidden ${PHONE_PLACE[phonePlace]}`}>
                <nav aria-label="Article" inert={phonePlace !== 'up'} onFocus={() => setFocusedBar('phone')} onBlur={leave} className="@container flex h-13 items-center gap-0.5 border-b border-edge bg-workspace px-1">
                    {back}
                    <TopButton title={title} onClick={backToTop} className="justify-center px-1" />
                    <StepButton neighbour={newer} direction="newer" hrefFor={hrefFor} onStep={onStep} />
                    <StepButton neighbour={older} direction="older" hrefFor={hrefFor} onStep={onStep} />
                </nav>
                <ReadingProgress />
            </div>
        </>
    );
}

// The title, in both bars: a button back to the top, as a sticky title is elsewhere. Its ↑ shows on hover or keyboard
// focus, with a tooltip, so the action is findable; the title itself is cut with an ellipsis.
function TopButton({ title, onClick, className }: { title: string; onClick: () => void; className: string }) {
    return (
        <button type="button" title="Back to the top" onClick={onClick} className={`group/top flex min-w-0 flex-1 items-center gap-1.5 rounded-tag text-ui font-bold ${className}`}>
            <span dir="auto" className="min-w-0 truncate group-hover/top:underline">
                <span className="sr-only">Back to the top: </span>
                {title}
            </span>
            <Icon name="move-up" size="inline" className="flex-none opacity-0 transition-opacity group-hover/top:opacity-100 group-focus-visible/top:opacity-100" />
        </button>
    );
}

// How far through the article, under both bars (only where the browser can fill it). The track is the skeleton tint: rule is ink, which hid the ink fill,
// and rule-soft turns to ink in high contrast.
function ReadingProgress() {
    return (
        <div className="reading-track h-[3px] bg-skeleton">
            <div className="reading-progress h-full bg-ink [forced-color-adjust:none] forced-colors:bg-[CanvasText]" />
        </div>
    );
}

// ↑ Newer or ↓ Older, named with the neighbour's title; the words give way to the arrows alone when the bar is narrow
// for its text (130% text on a phone). At an end of the list it stays in place, dimmed, and says why to a screen reader.
function StepButton({ neighbour, direction, hrefFor, onStep }: StepProps) {
    const isNewer = direction === 'newer';
    const word = isNewer ? 'Newer' : 'Older';
    const content = (
        <>
            <Icon name={isNewer ? 'move-up' : 'move-down'} size="inline" />
            <span aria-hidden="true" className="@max-[20.5em]:sr-only">
                {word}
            </span>
        </>
    );

    if (!neighbour) {
        return (
            <span className={`${PHONE_BUTTON} text-muted opacity-50`}>
                {content}
                <span className="sr-only">{isNewer ? 'This is the newest article.' : 'This is the oldest article.'}</span>
            </span>
        );
    }

    // As in the window: replace, so Back leaves the reader; only the way on (older) is rendered ahead in full.
    return (
        <Link
            href={hrefFor(neighbour.id)}
            replace
            prefetch={isNewer ? undefined : true}
            onClick={(event) => isPlainClick(event) && onStep(neighbour.id)}
            className={`${PHONE_BUTTON} hover:bg-ink/6`}
        >
            {content}
            <span className="sr-only">
                {word}: {neighbour.title}
            </span>
        </Link>
    );
}
