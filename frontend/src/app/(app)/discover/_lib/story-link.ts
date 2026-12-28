// The link on a story's title; its photo has the same address, for the pointer alone.
export function storyTitleLink(href: string): HTMLElement | null {
    return document.querySelector<HTMLElement>(`.discover-moods a[href="${CSS.escape(href)}"]:not([tabindex="-1"])`);
}
