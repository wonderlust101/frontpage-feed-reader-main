'use client';

// The black bubble beside a real control, the same for a tour's step and a first-time tip: it knows neither. It lies in the
// top layer, so over the header and without closing a menu, and waits while a menu or a dialog is open.

import { Fragment, useEffect, useEffectEvent, useId, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import { Icon, type IconName } from '@/components/ui/icon';
import { useIsApplePlatform } from '@/lib/hooks/use-is-apple-platform';
import { isMotionReduced } from '@/lib/preferences/reduced-motion';
import { tokenEasing } from '@/lib/token-easing';
import { isTypingTarget } from '@/lib/typing-target';
import { useAnchor, type Anchor } from '../hooks/use-anchor';
import { clamp, placeBubble, type Place } from '../place-bubble';
import { MORE, SEARCH_KEY } from '../tour-steps';

interface HintBubbleProps {
    // Another id is another step: the bubble glides over from where it stood.
    id: string;
    // The control's `data-tour` name; the first visible one counts. null: it points at nothing and stays where it stands.
    target: string | null;
    // What it is about besides the control, so kept clear too: a story's headline.
    keepClear?: (control: HTMLElement) => Element | null | undefined;
    // Above its control, starting where that does.
    isAtStart?: boolean;
    // For a tour's step: as it starts, its control is brought into sight and the bubble takes the focus. Without it, page and
    // focus stay as they are, and the words are read out politely.
    takesFocus?: boolean;
    icon?: IconName;
    title: string;
    // MORE and SEARCH_KEY in it are drawn as the ⋯ icon and the search shortcut.
    text: string;
    // Read out before, with another title: only that is.
    isTextHeard?: boolean;
    // A step's also while its control is out of sight; never from under an open menu or dialog.
    onEscape: () => void;
    // Its buttons, and what stands beside them.
    children: ReactNode;
}

interface HintActionProps { onClick: () => void; children: ReactNode }

// The ring stands this far round the control.
const RING_PX = 5;

// Where the first bubble comes from, in the middle, and where one without a control stands if none stood before it.
const START_Y = 84;

const SCREEN_EDGE = 12;

// The bubble's point keeps this far from its corners.
const POINT_INSET = 16;

const NUDGES_MS = [6000, 12_000];

// From a tip showing to its words being read out: ones that come with their live region are missed.
const TOLD_AFTER_MS = 100;

const FOCUSABLE = ':is(a[href], button, input, select, textarea, [tabindex]):not([tabindex="-1"], :disabled)';

export function HintBubble({ id, target, keepClear, isAtStart, takesFocus = false, icon = 'tour', title, text, isTextHeard = false, onEscape, children }: HintBubbleProps) {
    const titleId = useId();
    const textId = useId();
    const bubbleRef = useRef<HTMLDivElement>(null);
    const ringRef = useRef<HTMLSpanElement>(null);
    const controlRef = useRef<HTMLElement>(null);
    const sightRef = useRef<Anchor['sight']>('away');
    const placeRef = useRef<Place>(null);
    // The step whose control was looked for, and the one that has shown: each happens once.
    const soughtRef = useRef<string>(null);
    const arrivedRef = useRef<string>(null);
    // The dialog its control is in: from outside it, the bubble could be neither pressed nor read.
    const [dialog, setDialog] = useState<HTMLElement | null>(null);
    const [isShown, setIsShown] = useState(false);
    // Once: its words stay in the region, so they aren't read again as it comes back into sight.
    const [isTold, setIsTold] = useState(false);
    const words = <HintText text={text} />;

    function follow({ control, sight }: Anchor) {
        const bubble = bubbleRef.current;
        const layer = bubble?.parentElement;
        const host = control ? control.closest('dialog') : dialog;

        // Drawn again in the dialog first, and then asked again.
        if (host !== dialog)
            setDialog(host);

        if (!bubble || !layer || host !== dialog)
            return;

        // Marked, so a control that shows only under a pointer (a category's ⋯) shows while the ring is on it.
        if (control !== controlRef.current) {
            controlRef.current?.removeAttribute('data-hinted');
            control?.setAttribute('data-hinted', '');
        }

        controlRef.current = control;
        sightRef.current = sight;

        if (control && sight !== 'aside' && soughtRef.current !== id) {
            soughtRef.current = id;

            if (takesFocus && sight === 'away')
                control.scrollIntoView({ block: 'center', behavior: 'instant' });
        }

        const wasAway = layer.hasAttribute('data-away');
        const before = placeRef.current;
        const place = sight === 'clear' ? findPlace(bubble, layer, before, control, control && keepClear?.(control), isAtStart) : null;

        layer.toggleAttribute('data-away', !place);
        setIsShown(place !== null);

        if (!place)
            return;

        const isNew = arrivedRef.current !== id;

        placeRef.current = place;
        arrivedRef.current = id;
        draw(bubble, ringRef.current, place, control);

        if (isNew)
            arrive(bubble, ringRef.current, place, before);

        if (takesFocus && isNew)
            bubble.focus({ preventScroll: true });
        else if (takesFocus && wasAway)
            focusIfNowhere(bubble);
    }

    const endOnEscape = useEffectEvent((event: KeyboardEvent) => {
        const isOurs = isShown || (takesFocus && sightRef.current !== 'aside');

        if (event.key === 'Escape' && !event.defaultPrevented && isOurs && !isTypingTarget(event.target))
            onEscape();
    });

    useEffect(() => {
        const layer = bubbleRef.current?.parentElement;

        layer?.showPopover();

        // Next keeps a page it leaves, hidden, and runs this again when it shows once more.
        return () => layer?.hidePopover();
    }, [dialog]);

    useAnchor(bubbleRef, { id: dialog ? `${id}, in a dialog` : id, target }, follow);

    useEffect(() => {
        const listener = (event: KeyboardEvent) => endOnEscape(event);

        document.addEventListener('keydown', listener);

        return () => document.removeEventListener('keydown', listener);
    }, []);

    useEffect(() => {
        if (!isShown)
            return;

        const timer = setTimeout(() => setIsTold(true), TOLD_AFTER_MS);

        return () => clearTimeout(timer);
    }, [isShown]);

    // When it goes with the focus in it (Got It, Escape), the reader goes on from what it was about. A layout effect: the
    // bubble is still on the page then.
    useLayoutEffect(() => {
        const bubble = bubbleRef.current;

        return () => {
            if (bubble?.contains(document.activeElement))
                focusOn(controlRef.current);

            controlRef.current?.removeAttribute('data-hinted');
            controlRef.current = null;
        };
    }, [dialog]);

    const parts = (
        <>
            <div role="status" className="sr-only">
                {isTold && !takesFocus && (
                    <>
                        <p>{title}</p>
                        {!isTextHeard && <p>{words}</p>}
                    </>
                )}
            </div>
            <div popover="manual" className="hint-layer">
                {target !== null && <span ref={ringRef} aria-hidden="true" className="hint-ring" />}
                <div ref={bubbleRef} role="dialog" tabIndex={-1} aria-labelledby={titleId} aria-describedby={textId} className="hint-bubble">
                    <div className="hint-scroll">
                        <span aria-hidden="true" className="hint-sticker">
                            <Icon name={icon} className={icon === 'tour' ? 'stroke-2' : 'stroke-3'} />
                        </span>
                        <div>
                            <strong id={titleId} className="hint-title">
                                {title}
                            </strong>
                            <p id={textId}>{words}</p>
                        </div>
                        <div onClickCapture={ignoreDoubleClick} className="hint-actions">
                            {children}
                        </div>
                    </div>
                    {target !== null && <i aria-hidden="true" className="hint-point" />}
                </div>
            </div>
        </>
    );

    return dialog ? createPortal(parts, dialog) : parts;
}

// The one lemon button: Next, Show Me, Got It.
export function HintButton({ onClick, children }: HintActionProps) {
    return (
        <Button size="compact" onClick={onClick} className="h-auto! min-h-9 border-[1.5px]! py-1 max-sm:min-h-11 pointer-coarse:min-h-11">
            {children}
        </Button>
    );
}

// The way out beside it: End Tour, That's Enough, Close.
export function HintLink({ onClick, children }: HintActionProps) {
    return (
        <button type="button" onClick={onClick} className="min-h-11 px-2 font-semibold underline decoration-1 underline-offset-4 hover:decoration-2">
            {children}
        </button>
    );
}

function HintText({ text }: { text: string }) {
    const searchKey = useIsApplePlatform() ? '⌘K' : 'Ctrl K';

    return text.replace(SEARCH_KEY, searchKey).split(MORE).map((part, index) => (
        <Fragment key={index}>
            {index > 0 && <Icon name="more" label="More" className="mx-[0.0625em] inline-block size-[1.25em]! align-[-0.3em]" />}
            {part}
        </Fragment>
    ));
}

// Beside the control. Without one, where it stood before, moved up only if it is too tall for that now.
function findPlace(
    bubble: HTMLElement,
    layer: HTMLElement,
    before: Place | null,
    control: HTMLElement | null,
    about?: Element | null,
    isAtStart?: boolean,
): Place | null {
    const { width, height: layerHeight } = layer.getBoundingClientRect();
    const height = Math.min(layerHeight, keyboardTop());
    const size = { width: bubble.offsetWidth, height: bubble.offsetHeight };

    if (!control) {
        const { side, x, y } = before ?? { side: 'bottom', x: (width - size.width) / 2, y: START_Y };

        return {
            side,
            x: clamp(x, SCREEN_EDGE, width - SCREEN_EDGE - size.width),
            y: clamp(y, SCREEN_EDGE, height - SCREEN_EDGE - size.height),
        };
    }

    const target = control.getBoundingClientRect();
    const clear = about?.getBoundingClientRect();
    const header = headerHeight();
    const isOnTop = (target.top + target.bottom) / 2 < header || control.closest('dialog') !== null;

    return placeBubble({
        target,
        keepClear: clear?.width ? [clear] : [],
        bubble: size,
        view: { left: 0, top: isOnTop ? 0 : header, right: width, bottom: height },
        isAtStart,
    });
}

// Where the on-screen keyboard starts, which lies over the page without making it smaller. Zoomed in, the visual viewport
// tells nothing about it.
function keyboardTop(): number {
    const viewport = window.visualViewport;

    return viewport?.scale === 1 ? viewport.offsetTop + viewport.height : Infinity;
}

// The app's header measures itself into this, in px. On a page without that header it is still the token's own rem.
function headerHeight(): number {
    const height = getComputedStyle(document.documentElement).getPropertyValue('--shell-header-h');

    return height.endsWith('px') ? parseFloat(height) : 0;
}

function draw(bubble: HTMLElement, ring: HTMLElement | null, { side, x, y }: Place, control: HTMLElement | null) {
    bubble.dataset.side = side;
    Object.assign(bubble.style, { left: `${x}px`, top: `${y}px` });

    if (!control || !ring)
        return;

    const { left, top, width, height } = control.getBoundingClientRect();
    const [middle, length] = side === 'top' || side === 'bottom' ? [left + width / 2 - x, bubble.offsetWidth] : [top + height / 2 - y, bubble.offsetHeight];

    bubble.style.setProperty('--hint-point', `${clamp(middle, POINT_INSET, length - POINT_INSET)}px`);
    Object.assign(ring.style, {
        left: `${left - RING_PX}px`,
        top: `${top - RING_PX}px`,
        width: `${width + 2 * RING_PX}px`,
        height: `${height + 2 * RING_PX}px`,
    });
    ring.toggleAttribute('data-focused', control.matches(':focus-visible'));
}

// It glides over once, so the eye follows it, and the ring lands round the control, then nudges twice. A new step stops
// what the one before it still played.
function arrive(bubble: HTMLElement, ring: HTMLElement | null, to: Place, from: Place | null) {
    bubble.parentElement?.getAnimations({ subtree: true }).forEach((animation) => animation.cancel());

    if (!ring || isMotionReduced())
        return;

    const start = from ?? { x: (window.innerWidth - bubble.offsetWidth) / 2, y: START_Y };
    const easing = tokenEasing('out');

    bubble.animate({
        translate: [`${start.x - to.x}px ${start.y - to.y}px`, '0 0'],
        scale: [from ? 1 : 0.8, 1],
        opacity: [from ? 1 : 0, 1],
    }, { duration: 480, easing });
    ring.animate({ scale: [1.35, 1], opacity: [0, 1] }, { duration: 420, delay: 260, easing: tokenEasing('spring'), fill: 'backwards' });

    for (const delay of NUDGES_MS)
        ring.animate({ scale: [1, 1.08, 1], offset: [0, 0.4, 1] }, { duration: 480, delay, easing });
}

// Takes the focus back only if it is still nowhere a frame later: a closing menu or dialog gives it back first. A closed
// dialog's field counts as nowhere: the browser lets go of it only after that frame.
function focusIfNowhere(bubble: HTMLElement) {
    requestAnimationFrame(() => {
        const focused = document.activeElement;

        if (focused === document.body || focused?.closest('dialog:not([open])'))
            bubble.focus({ preventScroll: true });
    });
}

// The control, or, for a group of them, the one Tab would reach first.
function focusOn(control: HTMLElement | null) {
    const button = control?.matches(FOCUSABLE) ? control : control?.querySelector<HTMLElement>(FOCUSABLE);

    button?.focus({ preventScroll: true });
}

// Its second press may land on the next bubble's button, which can lie where the last one's was.
function ignoreDoubleClick(event: MouseEvent) {
    if (event.detail > 1)
        event.stopPropagation();
}
