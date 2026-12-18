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
    onOpenChange: (open: boolean) => void;
    // The foot: the link to the Reading page, or nothing for a guest. No reset here: that lives on the page.
    children?: ReactNode;
}

export function ReaderTuner({ id, aaRef, onOpenChange, children }: ReaderTunerProps) {
    const tunerRef = useRef<HTMLDivElement>(null);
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

        setIsShown(isOpen);
        onOpenChange(isOpen);

        if (!tuner || !isOpen) {
            delete document.documentElement.dataset.tuner;

            // Back to Aa only from inside (or from nowhere): a click outside keeps the focus it gave.
            if (!document.activeElement || document.activeElement === document.body || tuner?.contains(document.activeElement))
                aaRef.current?.focus({ preventScroll: true });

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

        const closeOnEscape = (event: KeyboardEvent) => {
            if (event.key === 'Escape' && !event.defaultPrevented)
                tuner.hidePopover();
        };

        const closeOutside = (event: PointerEvent) => {
            const target = event.target instanceof Node ? event.target : null;

            if (target && !tuner.contains(target) && !aaRef.current?.contains(target))
                tuner.hidePopover();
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

// Panel or sheet by the margin right of the reading column now, onto <html> (the page makes room for a sheet) and the
// tuner. The panel hangs just under Aa's bar, its right edge at the controls' end.
function placeTuner(tuner: HTMLElement, aa: HTMLElement | null): TunerPlacement {
    const root = document.documentElement;
    const column = document.querySelector('[data-reading-column]')?.getBoundingClientRect();
    const controls = aa?.closest('[data-reader-controls]')?.getBoundingClientRect();
    const end = controls?.right ?? 0;
    const placement = tunerPlacement({ freeMarginPx: column ? end - column.right : 0, remPx: parseFloat(getComputedStyle(root).fontSize), isTextAt200: root.dataset.textSize === '200' });

    root.dataset.tuner = placement;
    tuner.dataset.placement = placement;
    tuner.style.setProperty('--tuner-top', `${controls?.bottom ?? 0}px`);
    tuner.style.setProperty('--tuner-right', `${root.clientWidth - end}px`);

    return placement;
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
