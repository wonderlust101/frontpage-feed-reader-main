'use client';

// Which way the reader is going through the article: at the top, reading down, or turned back up (24px of upward
// travel, so a jitter doesn't flash the bar). Mirrored onto <html> as data-reading while mounted, for the CSS (D6).

import { useEffect, useState } from 'react';

export type ReadingDirection = 'top' | 'down' | 'up';

// Within the header's own height of the top, the page reads as at the top and the full header stays.
const TOP = 64;
const TURN_UP = 24;

export function useReadingDirection(): ReadingDirection {
    const [direction, setDirection] = useState<ReadingDirection>('top');

    useEffect(() => {
        let current: ReadingDirection = 'top';
        // The furthest point of the current travel: the lowest while going down, the highest while going up.
        let turn = window.scrollY;

        function onScroll() {
            const y = window.scrollY;

            if (y <= TOP)
                current = 'top';
            else if (y > turn)
                current = 'down';
            else if (current !== 'up' && turn - y >= TURN_UP)
                current = 'up';
            // A small move up while reading down: keep the lowest point and wait.
            else if (current !== 'up')
                return;

            turn = y;
            setDirection(current);
        }

        window.addEventListener('scroll', onScroll, { passive: true });

        return () => window.removeEventListener('scroll', onScroll);
    }, []);

    useEffect(() => {
        const html = document.documentElement;

        if (direction !== 'top')
            html.dataset.reading = direction;

        return () => {
            delete html.dataset.reading;
        };
    }, [direction]);

    return direction;
}
