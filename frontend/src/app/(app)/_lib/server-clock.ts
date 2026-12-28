// The time a reader's list is drawn by: the server's own, in the reader's zone, in its HTML and until the browser has taken
// that over; from then on the browser's, which moves each minute.

import { createContext, use } from 'react';
import { readerDayOptions, type DayOptions } from '@/features/items/day-groups';
import { useNow } from '@/lib/hooks/use-now';

export interface ServerClock {
    now: Date;
    options: DayOptions;
}

// null: the server doesn't know the visitor's zone.
export const ServerClockContext = createContext<ServerClock | null>(null);

export function useListClock(): ServerClock | null {
    const now = useNow();
    const server = use(ServerClockContext);

    return now ? { now, options: readerDayOptions() } : server;
}
