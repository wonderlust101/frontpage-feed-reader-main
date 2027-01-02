'use client';

import { useEffect, useRef } from 'react';

// Whether the page was left while this form's request was on its way: its failure then has no form to show in.
export function useHasLeft(): () => boolean {
    const hasLeft = useRef(false);

    useEffect(() => {
        hasLeft.current = false;

        return () => {
            hasLeft.current = true;
        };
    }, []);

    return () => hasLeft.current;
}
