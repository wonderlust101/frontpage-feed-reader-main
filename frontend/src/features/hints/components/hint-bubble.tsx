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
import { clamp, covers, grow, placeBubble, type Box, type Place } from '../place-bubble';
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
    // Left of its control and level with it, where that covers none of these.
    leftClearOf?: () => Box[];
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

interface PlaceOf {
    // Where it stood last.
    before: Place | null;
    control: HTMLElement | null;
    about?: Element | null;
    focused: Box | null;
    // With the focus in it the bubble stays: hiding would lose the reader's place.
    isFocusInside: boolean;
    isAtStart?: boolean;
    leftClearOf?: () => Box[];
}

// `source` isn't in the DOM types yet.
interface Layer extends HTMLElement { showPopover: (options?: { source: HTMLElement }) => void }

// The ring stands this far beside the control, or, near the screen's edge, as much less as keeps it whole. Above and below it
// is the least, clear of the lines there.
const RING_PX = 9;
const RING_LEAST_PX = 5;

// The ring's own edges, outside its box.
const RING_EDGE_PX = 7;

// The keyboard's ring reaches this far round what has the focus (globals.css).
const FOCUS_PX = 5;

// Where the first bubble comes from, in the middle, and where one without a control stands if none stood before it.
const START_Y = 84;

const SCREEN_EDGE = 12;

// The bubble's point keeps this far from its corners.
const POINT_INSET = 16;

const NUDGES_MS = [6000, 12_000];

// From a tip showing to its words being read out: ones that come with their live region are missed.
const TOLD_AFTER_MS = 100;

const OPERABLE = 'a[href], button, input, select, textarea';

const FOCUSABLE = `:is(${OPERABLE}, [tabindex]):not([tabindex="-1"], :disabled)`;

export function HintBubble({ id, target, keepClear, isAtStart, leftClearOf, takesFocus = false, icon = 'tour', title, text, isTextHeard = false, onEscape, children }: HintBubbleProps) {
    const titleId = useId();
    const textId = useId();
    const bubbleRef = useRef<HTMLDivElement>(null);
    const ringRef = useRef<HTMLSpanElement>(null);
    const controlRef = useRef<HTMLElement>(null);
    const sightRef = useRef<Anchor['sight']>('away');
    const placeRef = useRef<Place>(null);
    // What had the focus last outside the bubble, and what the layer was opened from.
    const focusedRef = useRef<Element | null>(null);
    const sourceRef = useRef<HTMLElement | null>(null);
    // The step whose control was looked for, and the one that has shown: each happens once.
    const soughtRef = useRef<string>(null);
    const arrivedRef = useRef<string>(null);
    // The dialog its control is in: from outside it, the bubble could be neither pressed nor read.
    const [dialog, setDialog] = useState<HTMLElement | null>(null);
    const [isShown, setIsShown] = useState(false);
    // Once: its words stay in the region, so they aren't read again as it comes back into sight.
    const [isTold, setIsTold] = useState(false);
    const words = <HintText text={text} />;

    // For Tab a tip comes right after its control, wherever the page has it: that goes by what opened its layer.
    function openFrom(layer: Layer, source: HTMLElement | null) {
        if (!source || source === sourceRef.current)
            return;

        sourceRef.current = source;
        layer.hidePopover();
        layer.showPopover({ source });
    }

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

        const isFocusInside = layer.contains(document.activeElement);

        // A menu its control opened took over that button's Tab.
        if (sight === 'aside')
            sourceRef.current = null;
        else if (!takesFocus && !isFocusInside)
            openFrom(layer, focusableIn(control));

        const isNew = arrivedRef.current !== id;
        const wasAway = layer.hasAttribute('data-away');
        const before = placeRef.current;

        // A step takes the focus as it starts. With the focus inside, what had it before still counts, or the bubble would
        // move away from under a press on it.
        if (takesFocus && isNew)
            focusedRef.current = null;
        else if (!isFocusInside)
            focusedRef.current = document.activeElement?.matches(':focus-visible') ? document.activeElement : null;

        const about = control && keepClear?.(control);
        const place = sight === 'clear' ? findPlace(bubble, layer, { before, control, about, focused: focusBox(focusedRef.current), isFocusInside, isAtStart, leftClearOf }) : null;

        layer.toggleAttribute('data-away', !place);
        setIsShown(place !== null);

        if (!place)
            return;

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

        sourceRef.current = null;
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
                focusableIn(controlRef.current)?.focus({ preventScroll: true });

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

// Beside the control. Without one, where it stood before, moved up only if it is too tall for that now. Null also while it
// could only stand over what the keyboard is on.
function findPlace(bubble: HTMLElement, layer: HTMLElement, { before, control, about, focused, isFocusInside, isAtStart, leftClearOf }: PlaceOf): Place | null {
    const { width, height: layerHeight } = layer.getBoundingClientRect();
    const view = { left: 0, top: 0, right: width, bottom: Math.min(layerHeight, keyboardTop()) };
    const size = { width: bubble.offsetWidth, height: bubble.offsetHeight };
    const place = control ? besideControl(control) : whereItStood();

    return place && focused && !isFocusInside && covers(place, size, focused) ? null : place;

    function whereItStood(): Place {
        const { side, x, y } = before ?? { side: 'bottom', x: (width - size.width) / 2, y: START_Y };

        return {
            side,
            x: clamp(x, SCREEN_EDGE, width - SCREEN_EDGE - size.width),
            y: clamp(y, SCREEN_EDGE, view.bottom - SCREEN_EDGE - size.height),
        };
    }

    function besideControl(control: HTMLElement): Place | null {
        const target = control.getBoundingClientRect();
        const clear = about?.getBoundingClientRect();
        const header = headerHeight();
        const isOnTop = (target.top + target.bottom) / 2 < header || control.closest('dialog') !== null;

        return placeBubble({
            target,
            keepClear: clear?.width ? [clear] : [],
            focused,
            bubble: size,
            view: isOnTop ? view : { ...view, top: header },
            isAtStart,
            leftClearOf: leftClearOf?.(),
        });
    }
}

// What the keyboard is on, with its ring. Not a title: only code focuses that, to have it read out.
function focusBox(focused: Element | null): Box | null {
    const box = focused?.matches(OPERABLE) ? focused.getBoundingClientRect() : null;

    return box?.width ? grow(box, FOCUS_PX) : null;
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

// Measured first and moved after, by translate: the page isn't laid out again for each step of a scroll.
function draw(bubble: HTMLElement, ring: HTMLElement | null, { side, x, y }: Place, control: HTMLElement | null) {
    const { offsetWidth, offsetHeight } = bubble;
    const screen = bubble.parentElement?.getBoundingClientRect();
    const box = control?.getBoundingClientRect();

    bubble.dataset.side = side;
    bubble.style.translate = `${snap(x)}px ${snap(y)}px`;

    if (!control || !box || !screen || !ring)
        return;

    const [middle, length] = side === 'top' || side === 'bottom' ? [box.left + box.width / 2 - x, offsetWidth] : [box.top + box.height / 2 - y, offsetHeight];
    const left = ringRoom(box.left);
    const top = RING_LEAST_PX;

    bubble.style.setProperty('--hint-point', `${clamp(middle, POINT_INSET, length - POINT_INSET)}px`);
    Object.assign(ring.style, {
        translate: `${snap(box.left - left)}px ${snap(box.top - top)}px`,
        width: `${left + box.width + ringRoom(screen.width - box.right)}px`,
        height: `${box.height + 2 * RING_LEAST_PX}px`,
    });
    ring.toggleAttribute('data-focused', control.matches(':focus-visible'));
}

// From a side of the control to the ring, given how far that side is from the screen's edge.
function ringRoom(toEdge: number): number {
    return clamp(toEdge - RING_EDGE_PX, RING_LEAST_PX, RING_PX);
}

// On whole pixels of the screen, where left and top put a box by themselves and translate doesn't: its edges stay sharp.
function snap(px: number): number {
    return Math.round(px * window.devicePixelRatio) / window.devicePixelRatio;
}

// It glides over once, so the eye follows it, and the ring lands round the control, then nudges twice. A new step stops
// what the one before it still played.
function arrive(bubble: HTMLElement, ring: HTMLElement | null, to: Place, from: Place | null) {
    bubble.parentElement?.getAnimations({ subtree: true }).forEach((animation) => animation.cancel());

    if (!ring || isMotionReduced())
        return;

    const start = from ?? { x: (window.innerWidth - bubble.offsetWidth) / 2, y: START_Y };
    const easing = tokenEasing('out');

    // Added to where it stands, so it still goes along with a scroll.
    bubble.animate({ translate: [`${start.x - to.x}px ${start.y - to.y}px`, '0 0'] }, { duration: 480, easing, composite: 'add' });

    if (!from)
        bubble.animate({ scale: [0.8, 1], opacity: [0, 1] }, { duration: 480, easing });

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
function focusableIn(control: HTMLElement | null): HTMLElement | null {
    return control?.matches(FOCUSABLE) ? control : control?.querySelector<HTMLElement>(FOCUSABLE) ?? null;
}

// Its second press may land on the next bubble's button, which can lie where the last one's was.
function ignoreDoubleClick(event: MouseEvent) {
    if (event.detail > 1)
        event.stopPropagation();
}
