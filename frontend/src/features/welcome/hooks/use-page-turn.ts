// Which of the welcome's two pages shows. It is in the address, so Back returns to page 1 and a reload stays where the reader was.

import { useSearchParams } from 'next/navigation';
import { useEffect, useRef } from 'react';

export type WelcomePage = 'moods' | 'feeds';

interface PageTurn {
    page: WelcomePage;
    seeFeeds: () => void;
    goBack: () => void;
    // Right after a turn the buttons rest, so a double press on See My Feeds can't also press Follow.
    rest: () => void;
    isResting: () => boolean;
}

const REST_MS = 300;

// Page 2 with nothing picked is page 1.
export function usePageTurn(hasPicks: boolean): PageTurn {
    const asksForFeeds = useSearchParams().get('page') === 'feeds';
    const restsFrom = useRef(-Infinity);

    useEffect(() => {
        if (asksForFeeds && !hasPicks)
            window.history.replaceState(null, '', window.location.pathname);
    }, [asksForFeeds, hasPicks]);

    function rest() {
        restsFrom.current = performance.now();
    }

    function seeFeeds() {
        rest();
        window.history.pushState({ hasMoodsBefore: true }, '', '?page=feeds');
    }

    function goBack() {
        rest();

        // Opened at page 2, there is no page 1 to go back to: this one becomes it.
        if (window.history.state?.hasMoodsBefore)
            window.history.back();
        else
            window.history.replaceState(null, '', window.location.pathname);
    }

    return { page: asksForFeeds && hasPicks ? 'feeds' : 'moods', seeFeeds, goBack, rest, isResting: () => performance.now() - restsFrom.current < REST_MS };
}
