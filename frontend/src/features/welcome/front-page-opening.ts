// How the front page opens after Follow: the welcome stays on the screen until the page is whole, and where both have room the
// small front page grows into it, once. Set only in the browser, by the press itself, so a server render never sees it.

import { isMotionReduced } from '@/lib/preferences/reduced-motion';

// The navigation's transition type, which small-front-page.css answers to.
export const FRONT_PAGE_GROWS = 'front-page-grows';

// For the <ViewTransition> around the small front page and the one around the real one: one name, and only after Follow.
export const FRONT_PAGE_TRANSITION = { name: 'front-page', share: { [FRONT_PAGE_GROWS]: 'auto', default: 'none' }, default: 'none' };

// On a slow connection an empty front page is better than a welcome that seems stuck.
const LONGEST_HOLD_MS = 3000;

// Further than this from where it began, a press was a drag.
const DRAG_SLOP_PX = 10;

const FIRST_MOVES = ['pointerdown', 'keydown', 'wheel'] as const;

let opening: { hold: Promise<void>; grows: boolean } | null = null;

// Where the press that ended the motion began.
let press: PointerEvent;

// The transition types to go to the front page with.
export function openFrontPage(): string[] {
    const canGrow = CSS.supports('selector(:active-view-transition-type(a))');
    const grows = canGrow && matchMedia('(width >= 60rem)').matches && !isMotionReduced();

    opening = { hold: new Promise((resolve) => setTimeout(resolve, LONGEST_HOLD_MS)), grows };

    return grows ? [FRONT_PAGE_GROWS] : [];
}

export function welcomeHold(): Promise<void> | null {
    return opening?.hold ?? null;
}

export function isGrowing(): boolean {
    return opening?.grows ?? false;
}

export function endOpening(): void {
    opening = null;
}

// A press, a key or the wheel ends the motion at once, and still does what it does. Gives back what stops listening.
export function letReaderGoFirst(): () => void {
    const listening = new AbortController();

    function finish(event: Event) {
        listening.abort();

        if (event.type === 'pointerdown') {
            press = event as PointerEvent;
            window.addEventListener('click', passOn, { capture: true, once: true });
        }

        for (const animation of document.documentElement.getAnimations({ subtree: true })) {
            if ((animation.effect as KeyframeEffect | null)?.pseudoElement?.startsWith('::view-transition'))
                animation.finish();
        }
    }

    for (const move of FIRST_MOVES)
        window.addEventListener(move, finish, { capture: true, passive: true, signal: listening.signal });

    return () => listening.abort();
}

// The press began on the transition's picture of the page, so the browser gives the click to the root, not to what lies there.
function passOn(click: MouseEvent) {
    const isDrag = Math.hypot(click.clientX - press.clientX, click.clientY - press.clientY) > DRAG_SLOP_PX;

    if (!isDrag && click.target === document.documentElement)
        document.elementFromPoint(click.clientX, click.clientY)?.dispatchEvent(new MouseEvent('click', click));
}
