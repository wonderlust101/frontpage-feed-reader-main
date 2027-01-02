// shortcut: polls each frame (up to `until`) for a page's heading once the URL is its page (matched by title too when
// given: a replaced feed's page often has the same title). `onlyIfLost` gives up once something else has taken focus.

// How long to keep looking: a slow phone (or a busy CI runner) can take well over a second to render the new page.
const HEADING_WAIT_MS = 5_000;

// How many frames a pressed button may still be there after its answer: a slow device draws the page without it later.
const GOING_FRAMES = 10;

// After something the reader pressed has gone (a Try Again that worked): the title, unless focus is somewhere already.
export function focusHeadingIfLost({ preventScroll = false } = {}) {
    lookFor(GOING_FRAMES, preventScroll);
}

function lookFor(frames: number, preventScroll: boolean) {
    requestAnimationFrame(() => {
        if (isFocusLost())
            focusPageHeading({ href: window.location.pathname, onlyIfLost: true, preventScroll });
        else if (frames > 0)
            lookFor(frames - 1, preventScroll);
    });
}

function isFocusLost(): boolean {
    return document.activeElement === null || document.activeElement === document.body;
}

interface PageToFocus {
    href: string;
    title?: string;
    onlyIfLost?: boolean;
    // The page stays where the reader has it.
    preventScroll?: boolean;
    // The tour's question may come as the page does, and then keeps the focus.
    unlessAsked?: boolean;
}

export function focusPageHeading(page: PageToFocus, until = performance.now() + HEADING_WAIT_MS) {
    if (page.onlyIfLost && !isFocusLost())
        return;

    const heading = window.location.pathname === page.href.split(/[?#]/)[0]
        ? Array.from(document.querySelectorAll<HTMLElement>('main h1[tabindex="-1"]')).find((element) => (page.title === undefined || element.textContent?.trim() === page.title) && element.checkVisibility())
        : undefined;

    if (heading && page.unlessAsked && document.activeElement?.closest('.hint-bubble:has(.hint-pages)'))
        return;

    if (heading)
        heading.focus({ preventScroll: page.preventScroll });
    else if (performance.now() < until)
        requestAnimationFrame(() => focusPageHeading(page, until));
}
