'use client';

// Today's date as the visitor's clock has it. The prerendered page can't know it, so it holds the line until then.

import { useNow } from '@/lib/hooks/use-now';

// 'short' is a list's day heading ("Friday, Dec 25").
export function Today({ format }: { format: 'long' | 'short' }) {
    const now = useNow();

    return now ? now.toLocaleDateString('en-US', { weekday: 'long', month: format, day: 'numeric' }) : '\u00a0';
}
