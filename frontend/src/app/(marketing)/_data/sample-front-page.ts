// The landing's made-up front page: three views of fictional feeds across several topics (no real publishers), and the
// sidebar rows of the features' first example.

import type { IconName } from '@/components/ui/icon';

export interface SampleArticle {
    id: string;
    title: string;
    summary: string;
    source: string;
    time: string;
    sortAt: string;
}

export interface SampleView {
    key: 'all' | 'football' | 'news';
    name: string;
    icon: IconName;
    field: string;
    // The day heading's label: the day on All Items, the category's name on a category.
    heading: string;
    articles: SampleArticle[];
}

const STOCK: SampleArticle = {
    id: 'sample-stock',
    title: 'Why your stock tastes flat, and the one-hour fix',
    summary: 'Roast the bones first, keep it below a simmer, and salt at the very end. A side-by-side test of four methods.',
    source: 'Slow Kitchen',
    time: '12 min ago',
    sortAt: '2026-12-17T11:48:00Z',
};

const MIDFIELDER: SampleArticle = {
    id: 'sample-midfielder',
    title: 'The quiet midfielder who runs the best press in the league',
    summary: 'He rarely touches the ball in the final third. The heat maps show why every attack still goes through him.',
    source: 'Half Time',
    time: '40 min ago',
    sortAt: '2026-12-17T11:20:00Z',
};

export const SAMPLE_VIEWS: SampleView[] = [
    { key: 'all', name: 'All Items', icon: 'all-items', field: 'var(--color-field-lemon)', heading: 'Today', articles: [STOCK, MIDFIELDER] },
    {
        key: 'football',
        name: 'Football',
        icon: 'sport',
        field: 'var(--color-field-leaf)',
        heading: 'Football',
        articles: [
            MIDFIELDER,
            {
                id: 'sample-wet-tuesday',
                title: 'Five things we learned from a wet Tuesday night',
                summary: 'A back three that finally works, a keeper who can pass, and a manager who has stopped apologizing.',
                source: 'Terrace Talk',
                time: '1 hr ago',
                sortAt: '2026-12-17T11:00:00Z',
            },
        ],
    },
    {
        key: 'news',
        name: 'News',
        icon: 'news',
        field: 'var(--color-field-coral)',
        heading: 'News',
        articles: [
            {
                id: 'sample-briefing',
                title: 'Five stories to read before your coffee gets cold',
                summary: 'Rail strikes end, a heatwave moves north, and the long-delayed library finally opens its doors.',
                source: 'Night Desk',
                time: '3 hr ago',
                sortAt: '2026-12-17T09:00:00Z',
            },
            {
                id: 'sample-library',
                title: 'The library that took twelve years to open',
                summary: 'Delays, a flood and two architects later, the doors are open. We went in on day one.',
                source: 'Night Desk',
                time: '4 hr ago',
                sortAt: '2026-12-17T08:00:00Z',
            },
        ],
    },
];

// What the live line says when a view comes to the front: "Football: 2 unread, from Half Time and Terrace Talk."
export function viewSummary(view: SampleView): string {
    const sources = [...new Set(view.articles.map((article) => article.source))];

    return `${view.name}: ${view.articles.length} unread, from ${sources.join(' and ')}.`;
}

export interface SampleCategoryRow {
    name: string;
    field: string;
    unread: number;
}

export const SAMPLE_CATEGORY_ROWS: SampleCategoryRow[] = [
    { name: 'All Items', field: 'var(--color-field-lemon)', unread: 7 },
    { name: 'News', field: 'var(--color-field-coral)', unread: 3 },
    { name: 'Cooking', field: 'var(--color-field-tangerine)', unread: 2 },
    { name: 'Football', field: 'var(--color-field-leaf)', unread: 2 },
];
