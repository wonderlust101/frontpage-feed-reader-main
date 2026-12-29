'use client';

// Tells the tab's requests whose pages these are, and the reader when the tab showed somebody else's a moment ago.

import { useEffect, useLayoutEffect } from 'react';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { showReader, takeLeftReader } from '@/lib/shown-reader';

// `name` is null when the server couldn't say who is signed in; `readerKey` is then no reader's id.
export function useShownReader(readerKey: string, name: string | null): void {
    const { show } = useFeedbackActions();
    const id = name === null ? null : readerKey;

    // A layout effect: the lists ask in effects, which all come after.
    useLayoutEffect(() => {
        showReader(id);

        return () => showReader(null);
    }, [id]);

    useEffect(() => {
        const left = takeLeftReader();

        if (left && id && left !== id)
            show({ tone: 'done', icon: 'account', disc: 'var(--color-field-sky)', lead: `Signed in as ${name}`, message: 'This tab was showing another account.' });
    }, [id, name, show]);
}
