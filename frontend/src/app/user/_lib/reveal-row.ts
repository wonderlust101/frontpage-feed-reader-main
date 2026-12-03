// Brings a sidebar row back into view before its rename field reopens: its category unfolds (the caller's `expand`),
// and on a phone the drawer opens. The field focuses itself once drawn, which scrolls it into view.

export function revealRow(expand: () => void): void {
    expand();

    const opener = document.querySelector<HTMLElement>('[data-drawer-open]');
    const drawer = document.querySelector<HTMLDialogElement>('dialog[data-drawer]');

    // shortcut: opens the drawer by clicking its button, since AppShell's props stay as they are for now; give the drawer
    // an open() to call when the shell's props are reworked (frontend cleanup step 2e).
    if (opener?.checkVisibility() && !drawer?.open)
        opener.click();
}
