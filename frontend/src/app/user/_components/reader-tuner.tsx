'use client';

// The reader's Text popup: a non-modal popover (no scrim, the article stays live as its preview) right after Aa in the DOM,
// so Tab goes from Aa into it and on to ⋯. It opens as the panel under Aa or as the bottom sheet (tuner-placement.ts).

import { useEffect, useEffectEvent, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Icon } from '@/components/ui/icon';
import { TextControls } from '@/features/preferences/components/text-controls';
import { useReadingSettings } from '@/features/preferences/hooks/use-reading-settings';
import type { ReadingValues, TextSetting, TextValues } from '@/features/preferences/reading-settings';
import { usePinnedHeight } from '@/lib/hooks/use-pinned-height';
import { isMotionReduced } from '@/lib/preferences/reduced-motion';
import { tunerPlacement, type TunerPlacement } from '../_lib/tuner-placement';

interface ReaderTunerProps {
    id: string;
    // Aa, which opens it: the panel hangs from it, and focus goes back to it on close.
    aaRef: RefObject<HTMLButtonElement | null>;
    // `isReturning`: closed with focus going back to Aa, so its place holds the controls until it lands (use-reader-bars).
    onOpenChange: (open: boolean, isReturning?: boolean) => void;
    // The foot: the link to the Reading page, or nothing for a guest. No reset here: that lives on the page.
    children?: ReactNode;
}

export function ReaderTuner({ id, aaRef, onOpenChange, children }: ReaderTunerProps) {
    const tunerRef = useRef<HTMLDivElement>(null);
    // A press outside closes it and keeps the focus that press gives, so focus isn't sent back to Aa.
    const isClosedFromOutside = useRef(false);
    const [isShown, setIsShown] = useState(false);
    const { values, set } = useReadingSettings();
    const textValues: TextValues = { size: values.size, face: values.face, spacing: values.spacing, length: values.length };

    // The sheet's height, for the article's bottom padding and scroll padding while it is open.
    usePinnedHeight(tunerRef, '--tuner-sheet-h');

    // A shown tuner whose controls unmount (the Back row moving them across sm) is closed without a toggle event.
    const reportClosed = useEffectEvent(() => onOpenChange(false));

    const handleToggle = useEffectEvent((event: ToggleEvent) => {
        const tuner = tunerRef.current;
        const isOpen = event.newState === 'open';
        // Back to Aa when focus was in the tuner (now on <body>, as it hid) or nowhere; not after a press outside, or when
        // Escape was pressed with focus elsewhere on the page (⋯, the article).
        const focused = document.activeElement;
        const isReturning = !isOpen && !isClosedFromOutside.current && (!focused || focused === document.body || !!tuner?.contains(focused));

        isClosedFromOutside.current = false;
        setIsShown(isOpen);
        onOpenChange(isOpen, isReturning);

        if (!tuner || !isOpen) {
            delete document.documentElement.dataset.tuner;

            if (isReturning) {
                aaRef.current?.focus({ preventScroll: true });
                returnFocusToAa();
            }

            return;
        }

        const placement = placeTuner(tuner, aaRef.current);

        tuner.querySelector<HTMLElement>('.reader-tuner-body button, .reader-tuner-body select, .reader-tuner-body input')?.focus({ preventScroll: true });

        if (placement === 'sheet')
            requestAnimationFrame(() => revealReading(tuner, aaRef.current));
    });

    useEffect(() => {
        const tuner = tunerRef.current;

        tuner?.addEventListener('toggle', handleToggle);

        return () => tuner?.removeEventListener('toggle', handleToggle);
    }, []);

    // While open it is placed again: as a page Next kept hidden shows again (its cleanup cleared <html>), when the size
    // changes (200% is always the sheet; the column may widen) and on a resize (a turned phone, a resized window). A resize
    // that hides its bar (across lg) closes it, so nothing is left open out of reach. Escape anywhere, or a press outside
    // it and Aa, closes it too.
    useEffect(() => {
        const tuner = tunerRef.current;

        if (!isShown || !tuner)
            return;

        const place = () => {
            if (!tuner.checkVisibility())
                tuner.hidePopover();
            else
                placeTuner(tuner, aaRef.current);
        };

        // Escape inside a menu or dialog over the page (⋯'s menu) closes only that.
        const closeOnEscape = (event: KeyboardEvent) => {
            const target = event.target instanceof Element ? event.target : null;
            const layer = target?.closest(':popover-open, dialog[open]');

            if (event.key === 'Escape' && !event.defaultPrevented && (!layer || layer === tuner))
                tuner.hidePopover();
        };

        const closeOutside = (event: PointerEvent) => {
            const target = event.target instanceof Node ? event.target : null;

            if (target && !tuner.contains(target) && !aaRef.current?.contains(target)) {
                isClosedFromOutside.current = true;
                tuner.hidePopover();
            }
        };

        place();
        window.addEventListener('resize', place, { passive: true });
        document.addEventListener('keydown', closeOnEscape);
        document.addEventListener('pointerdown', closeOutside);

        return () => {
            window.removeEventListener('resize', place);
            document.removeEventListener('keydown', closeOnEscape);
            document.removeEventListener('pointerdown', closeOutside);
            delete document.documentElement.dataset.tuner;

            if (!tuner.isConnected)
                reportClosed();
        };
    }, [isShown, aaRef, values.size]);

    // The article is the preview: each change reflows it, so the paragraph being read is put back where it was.
    function change<Setting extends TextSetting>(setting: Setting, value: ReadingValues[Setting]) {
        const reading = readingBlock(aaRef.current);
        const before = reading?.getBoundingClientRect().top;

        set(setting, value);

        if (reading && before !== undefined)
            requestAnimationFrame(() => {
                const by = reading.getBoundingClientRect().top - before;

                if (Math.abs(by) > 1)
                    window.scrollBy({ top: by, behavior: 'auto' });
            });
    }

    return (
        <div ref={tunerRef} id={id} popover="manual" role="dialog" aria-labelledby={`${id}-title`} className="reader-tuner">
            <div className="reader-tuner-head">
                <p id={`${id}-title`} className="text-ui font-bold">
                    Text settings
                </p>
                <button type="button" popoverTarget={id} popoverTargetAction="hide" aria-label="Close text settings" className="reader-tuner-close">
                    <Icon name="close" />
                </button>
            </div>
            <div className="reader-tuner-body">
                <TextControls values={textValues} onChange={change} />
            </div>
            {children && <div className="reader-tuner-foot">{children}</div>}
        </div>
    );
}

// Panel or sheet by the margin right of the reading column and the text size, onto <html> (the page makes room for a sheet) and the
// tuner. The panel hangs just under Aa's bar, its right edge at the controls' end.
function placeTuner(tuner: HTMLElement, aa: HTMLElement | null): TunerPlacement {
    const root = document.documentElement;
    const column = document.querySelector('[data-reading-column]')?.getBoundingClientRect();
    const controls = aa?.closest('[data-reader-controls]')?.getBoundingClientRect();
    const end = controls?.right ?? 0;
    const placement = tunerPlacement({
        freeMarginPx: column ? end - column.right : 0,
        columnPx: column?.width ?? 0,
        sizePercent: Number(root.dataset.textSize ?? 100),
        remPx: parseFloat(getComputedStyle(root).fontSize),
    });

    root.dataset.tuner = placement;
    tuner.dataset.placement = placement;
    tuner.style.setProperty('--tuner-top', `${controls?.bottom ?? 0}px`);
    tuner.style.setProperty('--tuner-right', `${root.clientWidth - end}px`);

    return placement;
}

// Closing can move the controls from the Back row to the docked bar, unmounting the Aa that was just focused, and a bar
// may take a moment to show. For a few frames, focus that lands nowhere (or on an Aa now hidden) goes to the real Aa that
// can be seen; once it is settled, an Aa left off screen is scrolled into view. Focus the reader moves elsewhere stays.
const SETTLE_FRAMES = 20;

function returnFocusToAa(frame = 0) {
    const focused = document.activeElement;
    const aa = Array.from(document.querySelectorAll<HTMLElement>('[data-reader-controls] .reader-aa[popovertarget]')).find((button) => button.checkVisibility({ visibilityProperty: true }));
    const isLost = !focused || focused === document.body || !focused.isConnected || (focused.matches('.reader-aa') && !focused.checkVisibility({ visibilityProperty: true }));

    if (!isLost && focused !== aa)
        return;

    if (aa && focused !== aa)
        aa.focus({ preventScroll: true });

    if (frame < SETTLE_FRAMES) {
        requestAnimationFrame(() => returnFocusToAa(frame + 1));

        return;
    }

    const box = aa?.getBoundingClientRect();

    if (aa && box && (box.top < 0 || box.bottom > window.innerHeight))
        aa.scrollIntoView({ block: 'nearest' });
}

// The paragraph being read: the first of the article's blocks ending below Aa's bar.
function readingBlock(aa: HTMLElement | null): Element | undefined {
    const top = aa?.getBoundingClientRect().bottom ?? 0;

    return Array.from(document.querySelectorAll('[data-reading-column] .article-body > *')).find((block) => block.getBoundingClientRect().bottom > top);
}

// The paragraph being read is moved to end 1rem above the sheet; one taller than the room between them starts under the
// bar instead.
function revealReading(tuner: HTMLElement, aa: HTMLElement | null) {
    const top = aa?.getBoundingClientRect().bottom ?? 0;
    const sheetTop = tuner.getBoundingClientRect().top;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const reading = readingBlock(aa);

    if (!reading)
        return;

    const { top: start, bottom: end } = reading.getBoundingClientRect();

    if (end <= sheetTop - rem)
        return;

    const by = end - start > sheetTop - top - rem ? start - top : end - sheetTop + rem;

    if (by > 0)
        window.scrollBy({ top: by, behavior: isMotionReduced() ? 'auto' : 'smooth' });
}
