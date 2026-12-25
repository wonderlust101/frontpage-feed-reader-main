// Motion that plays once, as its element first shows. Never again when Next brings a hidden page back, as a CSS animation
// would, and never under reduced motion, where the page's own arrival fades it in.

import { useLayoutEffect, useRef, type RefObject } from 'react';
import { isMotionReduced } from '@/lib/preferences/reduced-motion';

export function useArrival<E extends HTMLElement>(arrive: (root: E) => void): RefObject<E | null> {
    const ref = useRef<E>(null);
    const hasPlayed = useRef(false);

    useLayoutEffect(() => {
        if (hasPlayed.current || !ref.current)
            return;

        hasPlayed.current = true;

        if (!isMotionReduced())
            arrive(ref.current);
    });

    return ref;
}
