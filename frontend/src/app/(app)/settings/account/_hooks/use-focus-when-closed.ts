'use client';

import { useEffect, useRef, type RefObject } from 'react';

// The button that opens a row, focused when the row closes. Only if focus went with the form: opening another row closes
// this one too, and its field has the focus by then (it takes it in a layout effect, which runs first).
export function useFocusWhenClosed(isOpen: boolean): RefObject<HTMLButtonElement | null> {
    const button = useRef<HTMLButtonElement>(null);
    const wasOpen = useRef(isOpen);

    useEffect(() => {
        if (wasOpen.current && !isOpen && document.activeElement === document.body)
            button.current?.focus();

        wasOpen.current = isOpen;
    }, [isOpen]);

    return button;
}
