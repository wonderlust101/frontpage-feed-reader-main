// Reopening a refused rename field: whether the reader is busy elsewhere, and bringing a sidebar row back into view.

import { isTypingTarget } from '@/lib/typing-target';

// Typing in a field or choosing in a select, or a dialog open (a confirm, a row's bottom sheet) in either view:
// reopening the field then would take focus from it, or open behind it.
export function isBusyElsewhere(): boolean {
    return isTypingTarget(document.activeElement) || document.querySelector('dialog[open]:not([data-drawer])') !== null;
}

// Its category unfolds (the caller's `expand`), and on a phone the drawer opens. The field focuses itself once drawn,
// which scrolls it into view.
export function revealRow(expand: () => void): void {
    expand();

    const opener = document.querySelector<HTMLElement>('[data-drawer-open]');
    const drawer = document.querySelector<HTMLDialogElement>('dialog[data-drawer]');

    // shortcut: opens the drawer by clicking its button, since AppShell gives no way to; pass it an open() when its props
    // next change.
    if (opener?.checkVisibility() && !drawer?.open)
        opener.click();
}
