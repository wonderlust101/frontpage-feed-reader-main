// Moves focus to a row of Settings › Subscriptions after it changes, so a keyboard or screen-reader user keeps their
// place instead of starting again from the top. A row carries data-row-key ("feed:<id>", "category:<id>"); focus goes
// to its selection box, or to its first control when the box is hidden (a phone outside Select). With no such row on
// screen, the page's main region takes focus.

// The row renders after the update that called this, which may land a few frames later when it follows a request.
const MAX_FRAMES = 10;

const CONTROLS = 'input, button, a, select';

// The first key is waited for, up to MAX_FRAMES; after that the first one on screen is focused.
export function focusLibraryRow(...keys: string[]) {
    let frame = 0;

    function attempt() {
        frame += 1;

        const isLastFrame = frame >= MAX_FRAMES;

        for (const key of isLastFrame ? keys : keys.slice(0, 1)) {
            const row = document.querySelector<HTMLElement>(`[data-row-key="${CSS.escape(key)}"]`);
            const control = row && Array.from(row.querySelectorAll<HTMLElement>(CONTROLS)).find((candidate) => candidate.checkVisibility());

            if (control) {
                control.focus();

                return;
            }
        }

        if (isLastFrame) {
            document.getElementById('main')?.focus();

            return;
        }

        requestAnimationFrame(attempt);
    }

    requestAnimationFrame(attempt);
}

export function categoryKey(id: string): string {
    return `category:${id}`;
}

export function feedKey(id: string): string {
    return `feed:${id}`;
}
