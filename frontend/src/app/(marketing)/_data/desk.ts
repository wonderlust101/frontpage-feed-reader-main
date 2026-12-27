// The stickers around the landing's name: made-up feeds and stories, each with its places by size of screen. The numbers
// were set by eye against the words (desk-layout.ts says what they mean).

import type { IconName } from '@/components/ui/icon';
import type { Spot } from '../_lib/desk-layout';
import type { SampleArticleId } from './sample-front-page';

interface Places {
    // The first is where it goes, the rest are for when that would cover the words; none, and it isn't on such a screen.
    desktop: Spot[];
    phone: Spot[];
    wide: Spot[];
}

export type DeskSticker = Places
    & (
        | { kind: 'story'; article: SampleArticleId; title?: string }
        | { kind: 'tab'; feed: string }
        // `size` in the stickers' em.
        | { kind: 'letter'; letter: string; size: number }
        | { kind: 'topic'; icon: IconName; field: string; size: number }
    );

export const DESK: DeskSticker[] = [
    { kind: 'story', article: 'stock', desktop: [at('tl', 2.4, 15.4, -9)], phone: [at('tl', -0.6, 11, -9), at('tl', -1.7, 10.2, -9)], wide: [at('tl', 15, 21, -8)] },
    { kind: 'story', article: 'library', desktop: [at('bl', 2.6, 11.7, -5), at('bl', 1.2, 9.6, -5)], phone: [at('bl', 2.4, 2.7, -7)], wide: [at('bl', 19, 20, -5)] },
    // Three lines, as the others.
    { kind: 'story', article: 'midfielder', title: 'The quiet midfielder who runs the best press', desktop: [at('tr', 2.4, 15.4, 8)], phone: [at('tr', -0.6, 11.4, 8), at('tr', -1.7, 10.6, 8)], wide: [at('tr', 16, 24, 8)] },
    { kind: 'story', article: 'bread', desktop: [at('br', 2.6, 12.3, -6), at('br', 1.2, 9.6, -6)], phone: [at('br', 2.4, 2.8, 8)], wide: [at('br', 17, 22, -6)] },
    { kind: 'tab', feed: 'Half Time', desktop: [at('tl', 8.3, 8.1, 5)], phone: [], wide: [at('tl', 57, 9.5, 5)] },
    { kind: 'tab', feed: 'Sunday Skillet', desktop: [at('tr', 8.3, 8.1, 5)], phone: [], wide: [at('tr', 62, 10, 5)] },
    { kind: 'tab', feed: 'Nearby Ledger', desktop: [at('bl', 9.2, 17.9, 5), at('bl', 5.4, 20, 5)], phone: [at('bl', 14, 1.4, -4)], wide: [at('bl', 58, 33, 5)] },
    { kind: 'tab', feed: 'Tap-In and Tea', desktop: [at('br', 9.2, 18.7, -4), at('br', 5.4, 20.4, -4), at('br', 4.2, 17.6, -4)], phone: [], wide: [at('br', 60, 34, -4)] },
    { kind: 'tab', feed: 'Cranky Loaf', desktop: [at('bl', 2.8, 2, 7)], phone: [], wide: [at('bl', 10, 4, 7)] },
    { kind: 'tab', feed: 'Tap-In and Tea', desktop: [at('bl', 18.3, 1.4, 4)], phone: [at('br', 11.6, 1.2, -5)], wide: [at('bl', 84, 4.5, 4)] },
    { kind: 'tab', feed: 'Half Time', desktop: [at('br', 18.3, 1.4, -6)], phone: [], wide: [at('br', 86, 5, -6)] },
    { kind: 'tab', feed: 'Nearby Ledger', desktop: [], phone: [], wide: [at('tl', 12, 47, -5)] },
    { kind: 'tab', feed: 'Sunday Skillet', desktop: [], phone: [], wide: [at('tr', 11, 49, 4)] },
    { kind: 'letter', letter: 'S', size: 4.4, desktop: [at('bl', 11, 10, 9)], phone: [at('br', 10.4, 5.4, 8)], wide: [at('bl', 66, 18.5, 9)] },
    { kind: 'letter', letter: 'H', size: 4, desktop: [at('tr', 6, 24.3, -10)], phone: [], wide: [at('tr', 38, 43, -10)] },
    { kind: 'letter', letter: 'T', size: 3.6, desktop: [at('tl', 6.2, 24.6, -7)], phone: [at('tl', 9.2, 6.8, -7), at('tl', 4.4, 9, -7), at('tl', 6.4, 4.4, -7)], wide: [at('tl', 38, 41, -7)] },
    { kind: 'letter', letter: 'C', size: 3.8, desktop: [at('br', 10, 3.6, 6)], phone: [], wide: [at('br', 42, 7.5, 6)] },
    { kind: 'topic', icon: 'sport', field: 'var(--color-field-leaf)', size: 6.2, desktop: [at('tl', 10.5, 15.7, -6)], phone: [], wide: [at('tl', 60, 26, -6)] },
    { kind: 'topic', icon: 'food', field: 'var(--color-field-tangerine)', size: 4.8, desktop: [at('tr', 10.5, 15.7, 8)], phone: [at('tr', 9.6, 6.6, 8), at('tr', 4.4, 9.2, 8), at('tr', 3.6, 8.2, 8), at('tr', 14.4, 4.2, 8)], wide: [at('tr', 58, 29, 8)] },
    { kind: 'topic', icon: 'newsletter', field: 'var(--color-field-rose)', size: 7, desktop: [at('bl', 9.1, 3.1, -8)], phone: [at('bl', 10.6, 5.2, -8)], wide: [at('bl', 42, 8, -8)] },
    { kind: 'topic', icon: 'website', field: 'var(--color-field-sky)', size: 5.6, desktop: [at('br', 10.5, 10.9, 9)], phone: [], wide: [at('br', 64, 19, 9)] },
    { kind: 'topic', icon: 'feed', field: 'var(--color-field-aqua)', size: 7.4, desktop: [at('br', 4, 2.5, 10)], phone: [], wide: [at('br', 12, 5.5, 10)] },
];

function at(corner: Spot['corner'], x: number, y: number, tilt: number): Spot {
    return { corner, x, y, tilt };
}
