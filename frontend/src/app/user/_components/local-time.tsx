'use client';

// A date in the reader's own zone and locale: nothing on the server or while hydrating, so the two never disagree.

import { formatDate, readerDayOptions } from '@/features/items/day-groups';
import { useNow } from '@/lib/hooks/use-now';

export function LocalTime({ iso, style }: { iso: string; style: Parameters<typeof formatDate>[1] }) {
    const now = useNow();

    return now && <time dateTime={iso}>{formatDate(iso, style, now, readerDayOptions())}</time>;
}
