// Whether the reader is in this field of a form. Its error is then said aloud: focus has nowhere to move, so a screen reader
// would stay silent. Any other field gets the focus, and its error is read with it.
export function isFieldFocused(name: string): boolean {
    const focused = document.activeElement;

    return focused instanceof HTMLInputElement && focused.name === name;
}
