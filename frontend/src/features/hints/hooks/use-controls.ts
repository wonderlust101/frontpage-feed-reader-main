// Which of the tour's controls the page has right now, by their `data-tour` names.

import { useEffect, useState } from 'react';
import { controlsOnPage } from '../controls';

// null until `page` (its address) has settled. While the same page loads anew, as with another filter, what was there counts.
export function useControls(page: string): readonly string[] | null {
    const [settled, setSettled] = useState<{ page: string; names: readonly string[] } | null>(null);

    // Looked up once the page is drawn: while React renders, the one before it is still there.
    useEffect(() => {
        function look() {
            const names = controlsOnPage();

            if (names)
                setSettled((known) => (known?.page === page && known.names.join() === names.join() ? known : { page, names }));
        }

        // Any attribute: a page kept for Back is hidden by its style, the closed sidebar by one on <html>.
        const changes = new MutationObserver(look);

        changes.observe(document.documentElement, { subtree: true, childList: true, attributes: true });
        window.addEventListener('resize', look);
        look();

        return () => {
            changes.disconnect();
            window.removeEventListener('resize', look);
        };
    }, [page]);

    return settled?.page === page ? settled.names : null;
}
