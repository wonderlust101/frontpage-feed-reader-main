'use client';

// The reader's two overlay bars, which take no layout space: from lg, a slim bar docked under the header once the title
// scrolls away; below lg, ← Back and the title (back to the top) in the header's place on a scroll up, over a 3px progress line.

import { useEffect, useState, type FocusEvent, type ReactNode, type RefObject } from 'react';
import { Icon } from '@/components/ui/icon';
import { useReadingDirection } from '../_hooks/use-reading-direction';
import { READER_FRAME_X } from '../_lib/reader-frame';

interface ReaderBarsProps {
    // The article's title, watched: the docked bar shows once it has scrolled away.
    titleRef: RefObject<HTMLElement | null>;
    // The docked bar's start (Back and the trail) and the phone bar's Back, both with Back's history rule.
    backRow: ReactNode;
    back: ReactNode;
    title: string;
}

// Under the lg header (4rem); hidden, it fades out and, being inert, is out of the keyboard's reach.
const DOCK_SHOWN = 'visible opacity-100';
const DOCK_HIDDEN = 'invisible opacity-0';
// The phone bar sits under the header (4rem; at the top of the screen where the header doesn't stick). Its place: gone at
// the top (the header shows), only its progress line at the screen's top while reading down (the header is hidden then;
// all of it gone where the browser can't fill the line, so no bare edge shows), and under the header when it comes back.
const PHONE_PLACE = {
    top: '-translate-y-[calc(100%+var(--shell-header-h))]',
    down: 'translate-y-[calc(-100%-var(--shell-header-h)+3px)] not-supports-[animation-timeline:scroll()]:-translate-y-[calc(100%+var(--shell-header-h))]',
    up: 'translate-y-0',
};

export function ReaderBars({ titleRef, backRow, back, title }: ReaderBarsProps) {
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
                className={`reader-dock fixed inset-x-0 top-(--shell-header-h) z-10 overflow-hidden bg-workspace transition-[opacity,visibility] duration-150 max-lg:hidden lg:left-sidebar lg:sidebar-collapsed:left-14 ${dockShown ? DOCK_SHOWN : DOCK_HIDDEN}`}
            >
                {/* On the reader page's frame, so Back sits exactly where the page's own Back row does. */}
                <div className="border-b border-edge">
                    {/* The title keeps at least 8rem beside a long trail, so the way back to the top never shrinks away. */}
                    <div className={`${READER_FRAME_X} flex h-13 items-center gap-1.5`}>
                        {backRow}
                        {/* The Trail's own separator and spacing (gap 1.5 + 0.5 = its gap-x-2), so the title reads as its last crumb. */}
                        <span aria-hidden="true" className="mx-0.5 text-ink-2">
                            /
                        </span>
                        <TopButton title={title} onClick={backToTop} className="-ml-2 min-w-32 px-2 text-left" />
                    </div>
                </div>
                <ReadingProgress />
            </nav>
            <div className={`reader-phone fixed inset-x-0 top-(--shell-header-h) z-10 transition-[translate] duration-200 ease-out [@media(width<=20rem)]:top-0 lg:hidden [@media(max-height:24rem)]:top-0 ${PHONE_PLACE[phonePlace]}`}>
                <nav aria-label="Article" inert={phonePlace !== 'up'} onFocus={() => setFocusedBar('phone')} onBlur={leave} className="@container flex h-13 items-center gap-0.5 border-b border-edge bg-workspace px-1">
                    {back}
                    {/* No steps here: the margin and the end's Next row carry them, as in the docked bar. */}
                    <TopButton title={title} onClick={backToTop} className="-ml-1 min-w-0 pr-3 pl-2 text-left" />
                </nav>
                <ReadingProgress />
            </div>
        </>
    );
}

// The title, in both bars: a button back to the top, as a sticky title is elsewhere, as tall as its bar so a thumb that
// lands above or below the text still hits it. Its ↑ shows on hover or keyboard
// focus, with a tooltip, so the action is findable; the title itself is cut with an ellipsis.
// Drawn inside the button, as list rows draw theirs: as tall as its bar, an outside ring lost its top edge to the docked
// bar's clip and, on a phone, to the header above. Important: the global :focus-visible ring sits outside the layers.
// The ring sits 5px in and is 2px wide, so each bar gives the button 8px of side padding (pulled back with a negative
// margin, so the title doesn't move) and the ring clears the text.
const INSET_FOCUS = 'focus-visible:-outline-offset-[5px]! focus-visible:shadow-[inset_0_0_0_5px_var(--color-focus-halo)]!';

function TopButton({ title, onClick, className }: { title: string; onClick: () => void; className: string }) {
    return (
        <button type="button" title="Back to the top" onClick={onClick} className={`group/top flex flex-1 items-center gap-1.5 self-stretch rounded-tag text-ui font-bold ${INSET_FOCUS} ${className}`}>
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
