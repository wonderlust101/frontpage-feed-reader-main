'use client';

import type { MouseEvent } from 'react';
import { useSettings, useSettingsActions } from '../_lib/settings-store';

// On a phone in Select mode, a tap anywhere on a row (not on one of its controls) toggles it; otherwise undefined.
export function useRowTap(): (key: string) => ((event: MouseEvent<HTMLElement>) => void) | undefined {
    const isSelecting = useSettings((state) => state.isSelecting);
    const { toggle } = useSettingsActions();

    return (key) =>
        isSelecting
            ? (event) => {
                    if (!(event.target instanceof Element) || !event.target.closest('a, button, select, input, label, textarea'))
                        toggle(key);
                }
            : undefined;
}
