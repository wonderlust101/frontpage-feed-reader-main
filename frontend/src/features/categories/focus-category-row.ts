// Moves focus to a row after the list changes under it. The panel and the phone drawer both draw every row, so the
// link on screen gets it; the next href is tried when a row is gone.

export function focusCategoryRow(...hrefs: string[]) {
    // The row renders after the update that called this, so wait a frame.
    requestAnimationFrame(() => {
        for (const href of hrefs) {
            const links = document.querySelectorAll<HTMLAnchorElement>(`a[href="${CSS.escape(href)}"]`);
            const link = Array.from(links).find((candidate) => candidate.checkVisibility());

            if (link) {
                link.focus();

                return;
            }
        }
    });
}
