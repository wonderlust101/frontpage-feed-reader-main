// Which of the tour's controls the page has right now, by their `data-tour` names.

import { useEffect, useState } from 'react';
import { isTypingTarget } from '@/lib/typing-target';
import { controlsOnPage } from '../controls';
import { stepsLeft } from '../tour-state';
import type { TourStop } from '../tour-steps';

// null until `page` (its address) has settled. What was there still counts while the same page loads anew, as with another
// filter, while the reader types (a name field stands in its row's place), and once every control of `stop`'s tour is out of
// sight: scrolling moves an article's to its bar, and for a moment neither place has them.
export function useControls(page: string, stop: TourStop | null): readonly string[] | null {
    const [settled, setSettled] = useState<{ page: string; names: readonly string[] } | null>(null);

    // Looked up once the page is drawn: while React renders, the one before it is still there.
    useEffect(() => {
        const hasStep = (names: readonly string[]) => stop !== null && stepsLeft(stop, 0, names).length > 0;

        function look() {
            const names = controlsOnPage();
            const isTyping = isTypingTarget(document.activeElement);

            if (!names)
                return;

            setSettled((known) => {
                const isKnown = known?.page === page && (isTyping || known.names.join() === names.join() || (hasStep(known.names) && !hasStep(names)));

                return isKnown ? known : { page, names };
            });
        }

        // Once a field's place is filled again: it loses the focus before its row is back.
        const lookAfter = () => queueMicrotask(look);

        // Any attribute: a page kept for Back is hidden by its style, the closed sidebar by one on <html>. Not the bubble's
        // own, which moves with every scroll.
        const changes = new MutationObserver((records) => {
            if (records.some(({ target }) => !(target instanceof Element && target.closest('.hint-layer'))))
                look();
        });

        changes.observe(document.documentElement, { subtree: true, childList: true, attributes: true });
        window.addEventListener('resize', look);
        window.addEventListener('focusout', lookAfter);
        look();

        return () => {
            changes.disconnect();
            window.removeEventListener('resize', look);
            window.removeEventListener('focusout', lookAfter);
        };
    }, [page, stop]);

    return settled?.page === page ? settled.names : null;
}
