// shortcut: polls each frame (up to `until`) for a page's heading once the URL is its page (matched by title too when
// given: a replaced feed's page often has the same title); a navigation focus hook in the shell if a fourth place needs this.
export function focusPageHeading(page: { href: string; title?: string }, until: number) {
    const heading = window.location.pathname === page.href.split(/[?#]/)[0]
        ? Array.from(document.querySelectorAll<HTMLElement>('main h1[tabindex="-1"]')).find((element) => (page.title === undefined || element.textContent?.trim() === page.title) && element.checkVisibility())
        : undefined;

    if (heading)
        heading.focus();
    else if (performance.now() < until)
        requestAnimationFrame(() => focusPageHeading(page, until));
}
