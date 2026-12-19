'use client';

// A search or filter's result, said once it settles: what the list head shows ("2 of 5 feeds"), which a screen reader
// would otherwise never hear. Opening the page, or a view, says nothing.

import { useEffect, useEffectEvent, useRef } from 'react';

// Long enough for a typist to finish the word.
const SETTLE_MS = 600;

// `narrowing`: what narrows the list (the search and the filters), which says the count again whenever it changes.
export function useSayCount(narrowing: string, count: string, say: (message: string) => void) {
    const said = useRef(narrowing);
    const sayCount = useEffectEvent(() => say(count));

    useEffect(() => {
        if (said.current === narrowing)
            return;

        said.current = narrowing;

        const timer = setTimeout(sayCount, SETTLE_MS);

        return () => clearTimeout(timer);
    }, [narrowing]);
}
