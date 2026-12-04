// Moves focus to a category-list row after it changes, trying the next target when a row is gone. Panel and drawer
// both draw every row, so the visible link gets it; a target is an href, or a row key where an href shows twice.

// The row renders after the update that called this, which may land a few frames later when it follows a request.
const MAX_FRAMES = 10;

// The first href is waited for, up to MAX_FRAMES; after that the first one on screen is focused. With none on screen
// (Settings has taken the sidebar over), the page's main region takes focus, so it isn't lost.
export function focusCategoryRow(...targets: string[]) {
    let frame = 0;

    function attempt() {
        frame += 1;

        const isLastFrame = frame >= MAX_FRAMES;
        const candidates = isLastFrame ? targets : targets.slice(0, 1);

        for (const target of candidates) {
            const row = target.startsWith('/') ? `a[href="${CSS.escape(target)}"]` : `[data-row-key="${CSS.escape(target)}"] a[data-row-link]`;
            const links = document.querySelectorAll<HTMLAnchorElement>(`[data-category-list] ${row}`);
            const link = Array.from(links).find((candidate) => candidate.checkVisibility());

            if (link) {
                link.focus();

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
