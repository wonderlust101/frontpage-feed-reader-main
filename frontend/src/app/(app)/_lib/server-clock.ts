// The time a reader's list is drawn by: when it was read, in their zone, in the server's HTML; then the browser's own. The
// server never asks for the time: Next would throw away the copy of the page it keeps.

import { createContext, use } from 'react';
import { readerDayOptions, type DayOptions } from '@/features/items/day-groups';
import { useNow } from '@/lib/hooks/use-now';

export interface ListClock {
    now: Date;
    options: DayOptions;
}

// null: the server doesn't know the visitor's zone.
export const ServerDaysContext = createContext<DayOptions | null>(null);

// `readAt`: when the list was read, in ms, the same on both sides.
export function useListClock(readAt: number): ListClock | null {
    const now = useNow();
    const days = use(ServerDaysContext);

    if (now)
        return { now, options: readerDayOptions() };

    return days && { now: new Date(readAt), options: days };
}
