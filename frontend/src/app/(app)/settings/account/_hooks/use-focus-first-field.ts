'use client';

import { useLayoutEffect, useRef, type RefObject } from 'react';

// For a form drawn in place of the button that opened it: its first field takes the focus, its text selected. A layout
// effect, not the form library's setFocus, which waits a tick and lets useFocusWhenClosed take the focus in between.
export function useFocusFirstField(): RefObject<HTMLFormElement | null> {
    const form = useRef<HTMLFormElement>(null);

    useLayoutEffect(() => {
        const field = form.current?.querySelector('input');

        field?.focus();
        field?.select();
    }, []);

    return form;
}
