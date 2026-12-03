// Keyboard shortcuts stay out of the way while the reader is typing in a field, or choosing in a select (its letters
// pick an option). A checkbox or button with focus isn't typing, so Ctrl/Cmd+Z still reaches Undo from a ticked row.

const NON_TEXT_INPUTS: ReadonlySet<string> = new Set(['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file', 'image']);

export function isTypingTarget(target: EventTarget | null): boolean {
    if (!(target instanceof HTMLElement))
        return false;

    if (target instanceof HTMLInputElement)
        return !NON_TEXT_INPUTS.has(target.type);

    return target.isContentEditable || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement;
}
