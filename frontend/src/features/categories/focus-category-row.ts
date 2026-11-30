// Moves focus to a row of the category list after it changes. The panel and the phone drawer both draw every row, so
// the link on screen gets it; the next href is tried when a row is gone. Only rows count: the logo links home too.

export function focusCategoryRow(...hrefs: string[]) {
    // The row renders after the update that called this, so wait a frame.
    requestAnimationFrame(() => {
        for (const href of hrefs) {
            const links = document.querySelectorAll<HTMLAnchorElement>(`[data-category-list] a[href="${CSS.escape(href)}"]`);
            const link = Array.from(links).find((candidate) => candidate.checkVisibility());

            if (link) {
                link.focus();

                return;
            }
        }
    });
}
