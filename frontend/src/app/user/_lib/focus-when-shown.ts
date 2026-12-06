// Moves focus to a row once it is drawn, for the reader's two screens (focus-category-row.ts, focus-library-row.ts).
// A row renders after the update that asked for it, which may land a few frames later when it follows a request.

// The first selector is waited for, up to `frames`; on the last frame the first of any that is on screen takes focus.
// Only a match that is shown counts (the panel and the drawer can both draw a row). With none, the main region takes
// focus, so it isn't lost. `onFound` takes over from the plain focus, for a caller that also scrolls.
export function focusWhenShown(selectors: string[], { frames = 10, onFound }: { frames?: number; onFound?: (element: HTMLElement) => void } = {}) {
    let frame = 0;

    function attempt() {
        frame += 1;

        const isLastFrame = frame >= frames;

        for (const selector of isLastFrame ? selectors : selectors.slice(0, 1)) {
            const target = Array.from(document.querySelectorAll<HTMLElement>(selector)).find((element) => element.checkVisibility());

            if (target) {
                if (onFound)
                    onFound(target);
                else
                    target.focus();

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
