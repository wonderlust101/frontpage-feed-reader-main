'use client';

// The reader's Text tuner: a non-modal popover (no scrim, the article stays live beside it) right after Aa in the DOM, so
// Tab goes from Aa into it and on to ⋯. It opens as the panel in the margin or as the bottom sheet (tuner-placement.ts).

import { useEffect, useEffectEvent, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { buttonClassName } from '@/components/ui/button';
import { TextTuner } from '@/features/preferences/components/text-tuner';
import { useReadingSettings } from '@/features/preferences/hooks/use-reading-settings';
import type { TextSetting, TextValues } from '@/features/preferences/reading-settings';
import { useMediaQuery } from '@/lib/hooks/use-media-query';
import { usePinnedHeight } from '@/lib/hooks/use-pinned-height';
import { isMotionReduced } from '@/lib/preferences/reduced-motion';
import { tunerPlacement, type TunerPlacement } from '../_lib/tuner-placement';

interface ReaderTunerProps {
    id: string;
    // Aa, which opens it: the panel hangs from it, and focus goes back to it on close.
    aaRef: RefObject<HTMLButtonElement | null>;
    onOpenChange: (open: boolean) => void;
    // The foot before Done: the link to the Reading page, or nothing for a guest. No reset here: that lives on the page.
    children?: ReactNode;
}

// A phone held sideways: the list, the open setting first, so its choices show above Done.
const SHORT_SCREEN = '(max-height: 24rem)';

export function ReaderTuner({ id, aaRef, onOpenChange, children }: ReaderTunerProps) {
    const tunerRef = useRef<HTMLDivElement>(null);
    const [open, setOpen] = useState<TextSetting>('size');
    const [isShown, setIsShown] = useState(false);
    const { values, set } = useReadingSettings();
    const isShort = useMediaQuery(SHORT_SCREEN, false);
    const layout = values.size === '200' || isShort ? 'open-first' : 'fit';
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
            aaRef.current?.focus();

            return;
        }

        const placement = placeTuner(tuner, aaRef.current);

        tuner.querySelector<HTMLElement>('.text-tuner-panel input:checked')?.focus({ preventScroll: true });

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
    // that hides its bar (across lg) closes it, so nothing is left open out of reach.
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

        place();

        // 200% lists the open setting first, and moving the chosen size drops its focus: it goes straight back.
        if (document.activeElement === document.body)
            tuner.querySelector<HTMLElement>('.text-tuner-panel input:checked')?.focus({ preventScroll: true });

        window.addEventListener('resize', place, { passive: true });

        return () => {
            window.removeEventListener('resize', place);
            delete document.documentElement.dataset.tuner;

            if (!tuner.isConnected)
                reportClosed();
        };
    }, [isShown, aaRef, values.size]);

    function closeOnEscape(event: KeyboardEvent<HTMLDivElement>) {
        if (event.key === 'Escape')
            event.currentTarget.hidePopover();
    }

    return (
        <div ref={tunerRef} id={id} popover="manual" role="dialog" aria-label="Text settings" onKeyDown={closeOnEscape} className="reader-tuner">
            <TextTuner open={open} onOpenChange={setOpen} layout={layout} values={textValues} onChange={set} />
            {/* Pinned at the foot; when the tuner is narrow or the screen short, only Done stays pinned (components.css). */}
            <div className="reader-tuner-foot">
                {children}
                <div className="reader-tuner-done">
                    <button type="button" popoverTarget={id} popoverTargetAction="hide" className={buttonClassName('primary', 'font-extrabold')}>
                        Done
                    </button>
                </div>
            </div>
        </div>
    );
}

// Panel or sheet by the margin right of the reading column now, onto <html> (the page makes room for a sheet) and the
// tuner. The panel hangs from the foot of Aa's bar (the controls stretch to it), its right edge at the controls' end.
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

// The paragraph being read (the first ending below the bar) is moved to end 1rem above the sheet; one taller than the
// room between them starts under the bar instead.
function revealReading(tuner: HTMLElement, aa: HTMLElement | null) {
    const top = aa?.getBoundingClientRect().bottom ?? 0;
    const sheetTop = tuner.getBoundingClientRect().top;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const reading = Array.from(document.querySelectorAll('[data-reading-column] .article-body > *')).find((block) => block.getBoundingClientRect().bottom > top);

    if (!reading)
        return;

    const { top: start, bottom: end } = reading.getBoundingClientRect();

    if (end <= sheetTop - rem)
        return;

    const by = end - start > sheetTop - top - rem ? start - top : end - sheetTop + rem;

    if (by > 0)
        window.scrollBy({ top: by, behavior: isMotionReduced() ? 'auto' : 'smooth' });
}
