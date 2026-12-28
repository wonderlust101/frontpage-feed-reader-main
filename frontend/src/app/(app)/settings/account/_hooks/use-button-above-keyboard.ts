'use client';

// On a phone the keyboard covers what stands below the field being typed in. This scrolls just enough for the form's button
// to show too; when both don't fit, the field wins.

import { useEffect, type RefObject } from 'react';

const GAP_PX = 16;

// `fields`: the part of the form that holds its fields.
export function useButtonAboveKeyboard(fields: RefObject<HTMLElement | null>): void {
    useEffect(() => {
        // The only thing that knows how much of the page the keyboard leaves.
        const screen = window.visualViewport;

        if (!screen)
            return;

        function showButton() {
            const field = document.activeElement;

            // Zoomed in, it is up to the reader what to look at.
            if (!screen || screen.scale > 1 || !(field instanceof HTMLInputElement) || !fields.current?.contains(field))
                return;

            const button = field.form?.querySelector('[type="submit"]');
            const hidden = (button?.getBoundingClientRect().bottom ?? 0) + GAP_PX - (screen.offsetTop + screen.height);
            const underTheBars = screen.offsetTop + (Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0);
            const room = field.getBoundingClientRect().top - underTheBars;

            if (hidden > 0 && room > 0)
                window.scrollBy({ top: Math.min(hidden, room), behavior: 'instant' });
        }

        // It may be open already, from the step before; if not, it comes a moment after the focus.
        showButton();
        screen.addEventListener('resize', showButton);

        return () => screen.removeEventListener('resize', showButton);
    }, [fields]);
}
