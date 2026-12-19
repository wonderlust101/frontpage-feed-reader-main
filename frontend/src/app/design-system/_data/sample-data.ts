// Item titles are illustrative. READER_CATEGORIES adds categories a reader might make, two still on "No color".

import { NO_FIELD, fieldOrNone, type Field, type FieldChoices } from '@/features/categories/fields';
import { GUEST_CATEGORIES } from '@/features/categories/guest-categories';

interface Category {
    id: string;
    name: string;
    field: Field;
    sources: string[];
}

// A sample article as the feed list draws it. `time` is the row's label in the format of its `day` folder.
export interface SampleItem {
    id: string;
    title: string;
    summary: string;
    url: string | null;
    source: string;
    category: string;
    day: 'today' | 'yesterday' | 'this-week';
    sortAt: string;
    time: string;
    full: string;
    // The feed sent nothing to read: the row opens the article's site (FRR-112).
    isLinkOnly?: boolean;
}

export const CATEGORY_IDS = GUEST_CATEGORIES.map((category) => category.id);

export const CATEGORY_PRESETS: FieldChoices = Object.fromEntries(GUEST_CATEGORIES.map((category) => [category.id, category.preset]));

export const CATEGORIES: Category[] = GUEST_CATEGORIES.map(sampleCategory);

// The one category the shapes specimen draws.
export const SAMPLE_CATEGORY = getCategory('technology');

export const READER_CATEGORIES: { name: string; field: Field }[] = [
    ...CATEGORIES.map((category) => ({ name: category.name, field: category.field })),
    { name: 'World news', field: NO_FIELD },
    { name: 'Film & TV', field: fieldOrNone('rose') },
    { name: 'Football', field: fieldOrNone('leaf') },
    { name: 'Cooking', field: NO_FIELD },
];

export const SAMPLE_READER = { name: 'Alex Morgan', email: 'alex@example.com', emailVerified: false };

export const SAMPLE_ITEMS: SampleItem[] = [
    {
        id: 'local-models',
        title: 'Notes on running small models locally for code review',
        summary: 'A week of letting a laptop-sized model read every pull request first: what it caught, what it missed and what it cost.',
        url: 'https://example.com/local-models',
        source: "Simon Willison's Weblog",
        category: 'artificial-intelligence',
        day: 'today',
        sortAt: '2026-12-04T09:42:00Z',
        time: '18 min ago',
        full: 'December 4, 2026 at 09:42',
    },
    {
        id: 'container-queries',
        title: 'Container queries in practice: three real layouts',
        summary: 'Three layouts that respond to their own width instead of the viewport, with the CSS for each and the cases where media queries still win.',
        url: 'https://example.com/container-queries',
        source: 'CSS-Tricks',
        category: 'programming',
        day: 'today',
        sortAt: '2026-12-04T09:15:00Z',
        time: '45 min ago',
        full: 'December 4, 2026 at 09:15',
    },
    {
        id: 'on-call',
        title: 'What on-call looks like at forty engineers',
        summary: 'Rotations, pages per week and the runbooks that actually get opened, from teams that stopped growing their pager load with headcount.',
        url: 'https://example.com/on-call',
        source: 'The Pragmatic Engineer',
        category: 'technology',
        day: 'today',
        sortAt: '2026-12-04T07:30:00Z',
        time: '2h ago',
        full: 'December 4, 2026 at 07:30',
    },
    {
        id: 'disclosure',
        title: 'Progressive disclosure, revisited',
        summary: 'Progressive disclosure, revisited',
        url: 'https://example.com/disclosure',
        source: 'Nielsen Norman Group',
        category: 'design',
        day: 'yesterday',
        sortAt: '2026-12-03T16:05:00Z',
        time: '16:05',
        full: 'December 3, 2026 at 16:05',
    },
    {
        id: 'cdn-logs',
        title: 'Why your CDN logs and your analytics disagree',
        summary: 'A short note without a link to an original page, so the whole excerpt shows: bots, cache hits and consent banners each count a visit differently, and none of them is wrong.',
        url: null,
        source: 'Netlify Blog',
        category: 'programming',
        day: 'yesterday',
        sortAt: '2026-12-03T08:20:00Z',
        time: '08:20',
        full: 'December 3, 2026 at 08:20',
    },
    {
        id: 'alt-text',
        title: 'Writing alt text people actually use',
        summary: 'What screen reader users told us about the alt text they skip, the alt text they rely on, and the difference between the two.',
        url: 'https://example.com/alt-text',
        source: 'A List Apart',
        isLinkOnly: true,
        category: 'design',
        day: 'this-week',
        sortAt: '2026-12-01T11:10:00Z',
        time: 'Tue 11:10',
        full: 'December 1, 2026 at 11:10',
    },
];

// Throws on an unknown id, which only happens if the sample data is edited wrongly.
export function getCategory(id: string): Category {
    const category = CATEGORIES.find((candidate) => candidate.id === id);

    if (!category)
        throw new Error(`Unknown category: ${id}`);

    return category;
}

function sampleCategory({ preset, sources, ...category }: (typeof GUEST_CATEGORIES)[number]): Category {
    return { ...category, sources: [...sources], field: fieldOrNone(preset) };
}
