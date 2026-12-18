'use client';

// Reading's live line on Settings' home, from this device's settings: "Onest · Text 100% · Device theme". Empty until the
// page is in the browser (the server can't know them); the longest line sits unseen in the same cell, so it never grows.

import { useSyncExternalStore } from 'react';
import { useReadingSettings } from '@/features/preferences/hooks/use-reading-settings';
import { READING_DEFAULTS, tileLine } from '@/features/preferences/reading-settings';

// The widest choices: Atkinson Hyperlegible, a three-figure size and Device.
const LONGEST_LINE = tileLine({ ...READING_DEFAULTS, face: 'atkinson', size: '200' });

export function ReadingStatus() {
    const { values } = useReadingSettings();
    const isLive = useSyncExternalStore(subscribeToNothing, () => true, () => false);

    return (
        <span className="grid">
            <span aria-hidden="true" className="invisible col-start-1 row-start-1">
                {LONGEST_LINE}
            </span>
            <span className="col-start-1 row-start-1">{isLive && tileLine(values)}</span>
        </span>
    );
}

function subscribeToNothing() {
    return () => {};
}
