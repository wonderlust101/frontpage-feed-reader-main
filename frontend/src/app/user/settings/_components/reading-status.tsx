'use client';

// Reading's live line on Settings' home, from this device's settings: "Onest · Text 100% · Device theme". Empty until the
// page is in the browser (the server can't know them, and the tile reserves the line).

import { useSyncExternalStore } from 'react';
import { useReadingSettings } from '@/features/preferences/hooks/use-reading-settings';
import { tileLine } from '@/features/preferences/reading-settings';

export function ReadingStatus() {
    const { values } = useReadingSettings();
    const isLive = useSyncExternalStore(subscribeToNothing, () => true, () => false);

    return isLive ? tileLine(values) : null;
}

function subscribeToNothing() {
    return () => {};
}
