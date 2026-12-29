// The landing's made-up front page: articles from fictional feeds (no real publishers), each written once, the views of
// the sample band, and the sidebar rows of the features' first example.

import type { ItemSummary } from '@frontpage/shared';
import type { IconName } from '@/components/ui/icon';
import type { RowTime } from '@/features/items/day-groups';
import { HOME_NAME } from '@/lib/home-name';

export type SampleCategory = 'Cooking' | 'Football' | 'News';

export interface SampleArticle {
    id: string;
    title: string;
    summary: string;
    source: string;
    category: SampleCategory;
    // As a row says it, newest first and the same in every picture. None is over 8 hours: the lists say "Today", so from
    // 8 in the morning they are right.
    time: string;
}

export interface SampleView {
    key: 'all' | 'cooking' | 'football';
    name: string;
    icon: IconName;
    field: string;
    // The day heading's label: the day on All Items, the category's name on a category.
    heading: string;
    // Newest first, the unread ones on top. As many as the tallest screen has room for.
    articles: SampleArticle[];
    unread: number;
}

export interface SampleCategoryRow {
    name: SampleCategory | typeof HOME_NAME;
    field: string;
    unread: number;
}

export const SAMPLE_FIELDS: Record<SampleCategory, string> = {
    Cooking: 'var(--color-field-tangerine)',
    Football: 'var(--color-field-leaf)',
    News: 'var(--color-field-coral)',
};

const ARTICLES = {
    stock: {
        title: 'Why your stock tastes flat, and the one-hour fix',
        summary: 'Roast the bones first, keep it below a simmer, and salt at the very end. A side-by-side test of four methods.',
        source: 'Sunday Skillet',
        category: 'Cooking',
        time: '12 min ago',
    },
    midfielder: {
        title: 'The quiet midfielder who runs the best press in the league',
        summary: 'He rarely touches the ball in the final third. The heat maps show why every attack still goes through him.',
        source: 'Half Time',
        category: 'Football',
        time: '40 min ago',
    },
    briefing: {
        title: 'Five stories to read before your coffee gets cold',
        summary: 'Rail strikes end, a heatwave moves north, and the long-delayed library finally opens its doors.',
        source: 'Nearby Ledger',
        category: 'News',
        time: '1h ago',
    },
    library: {
        title: 'The library that took twelve years to open',
        summary: 'Delays, a flood and two architects later, the doors are open. We went in on day one.',
        source: 'Nearby Ledger',
        category: 'News',
        time: '2h ago',
    },
    tuesday: {
        title: 'Five things we learned from a wet Tuesday night',
        summary: 'A back three that finally works, a keeper who can pass, and a manager who has stopped apologizing.',
        source: 'Tap-In and Tea',
        category: 'Football',
        time: '2h ago',
    },
    bread: {
        title: 'Bread for people who forget to feed the starter',
        summary: 'A loaf that waits for you: no schedule, no guilt, and a crust that still sings.',
        source: 'Cranky Loaf',
        category: 'Cooking',
        time: '3h ago',
    },
    pan: {
        title: 'The pan you already own is probably fine',
        summary: 'We cooked the same egg in six pans. The cheapest one came second, and here is why.',
        source: 'Sunday Skillet',
        category: 'Cooking',
        time: '4h ago',
    },
    keeper: {
        title: 'The keeper who learned to pass at thirty',
        summary: 'Two summers, one stubborn coach and about nine thousand short balls against a garage wall.',
        source: 'Tap-In and Tea',
        category: 'Football',
        time: '4h ago',
    },
    ferry: {
        title: 'The night ferry is back, and it is already full',
        summary: 'Bunks, bad coffee and a sunrise at sea. We booked the slow way across to see who else had.',
        source: 'Nearby Ledger',
        category: 'News',
        time: '5h ago',
    },
    beans: {
        title: 'A pot of beans that tastes like you tried',
        summary: 'One onion, one hour and the water you were about to pour away.',
        source: 'Sunday Skillet',
        category: 'Cooking',
        time: '5h ago',
    },
    clock: {
        title: 'The town that voted to keep its clock wrong',
        summary: 'It has run seven minutes slow for as long as anyone remembers. The repair lost by a landslide.',
        source: 'Nearby Ledger',
        category: 'News',
        time: '6h ago',
    },
    away: {
        title: 'An away end, a long train and one good save',
        summary: 'Four hundred people, five hours each way, and the thirty seconds that made it worth it.',
        source: 'Half Time',
        category: 'Football',
        time: '6h ago',
    },
    soup: {
        title: 'Leftover soup is better on day three',
        summary: 'We tasted the same pot every morning for a week, and wrote down when it stopped improving.',
        source: 'Sunday Skillet',
        category: 'Cooking',
        time: '6h ago',
    },
    driver: {
        title: 'One bus driver, one route, thirty thousand good mornings',
        summary: 'Friday is the last shift. Half the town plans to be on the final bus.',
        source: 'Nearby Ledger',
        category: 'News',
        time: '7h ago',
    },
    boring: {
        title: 'In praise of the boring one-nil',
        summary: 'No drama, no late winner, three points. We watched it twice so you don’t have to.',
        source: 'Half Time',
        category: 'Football',
        time: '7h ago',
    },
    knife: {
        title: 'One sharp knife beats six dull ones',
        summary: 'What to buy, what to skip, and the ten-minute habit that keeps it sharp.',
        source: 'Sunday Skillet',
        category: 'Cooking',
        time: '7h ago',
    },
    groundskeeper: {
        title: 'The groundskeeper who knows every blade by name',
        summary: 'Forty years, one pitch and a very strong opinion about dogs.',
        source: 'Tap-In and Tea',
        category: 'Football',
        time: '8h ago',
    },
    rice: {
        title: 'Stop rinsing this kind of rice',
        summary: 'Starch is the point. Three dishes where the cloudy water belongs in the pan.',
        source: 'Sunday Skillet',
        category: 'Cooking',
        time: '8h ago',
    },
} satisfies Record<string, Omit<SampleArticle, 'id'>>;

export type SampleArticleId = keyof typeof ARTICLES;

export const SAMPLE_ARTICLE_IDS = Object.keys(ARTICLES) as SampleArticleId[];

// The moment behind every article's `time`, for the item's own date fields: nobody sees or hears it.
const SAMPLE_MOMENT = '2026-12-17T12:00:00Z';

// How many are unread, the same in every picture.
export const UNREAD: Record<SampleCategory, number> = { News: 3, Cooking: 2, Football: 2 };
export const ALL_UNREAD = UNREAD.News + UNREAD.Cooking + UNREAD.Football;

export const SAMPLE_VIEWS: SampleView[] = [
    {
        key: 'all',
        name: HOME_NAME,
        icon: 'all-items',
        field: 'var(--color-field-lemon)',
        heading: 'Today',
        articles: sampleArticles(['stock', 'midfielder', 'briefing', 'library', 'tuesday', 'bread']),
        unread: ALL_UNREAD,
    },
    {
        key: 'cooking',
        name: 'Cooking',
        icon: 'food',
        field: SAMPLE_FIELDS.Cooking,
        heading: 'Cooking',
        articles: sampleArticles(['stock', 'bread', 'pan', 'beans', 'soup', 'knife']),
        unread: UNREAD.Cooking,
    },
    {
        key: 'football',
        name: 'Football',
        icon: 'sport',
        field: SAMPLE_FIELDS.Football,
        heading: 'Football',
        articles: sampleArticles(['midfielder', 'tuesday', 'keeper', 'away', 'boring', 'groundskeeper']),
        unread: UNREAD.Football,
    },
];

export const SAMPLE_CATEGORY_ROWS: SampleCategoryRow[] = [
    { name: HOME_NAME, field: 'var(--color-field-lemon)', unread: ALL_UNREAD },
    { name: 'News', field: SAMPLE_FIELDS.News, unread: UNREAD.News },
    { name: 'Cooking', field: SAMPLE_FIELDS.Cooking, unread: UNREAD.Cooking },
    { name: 'Football', field: SAMPLE_FIELDS.Football, unread: UNREAD.Football },
];

export function sampleArticles(ids: readonly SampleArticleId[]): SampleArticle[] {
    return ids.map((id) => ({ id: `sample-${id}`, ...ARTICLES[id] }));
}

// The item a shipped row, media row or card draws.
export function toSummary(article: SampleArticle): ItemSummary {
    return {
        id: article.id,
        shortId: article.id,
        feed: { id: article.source, title: article.source, slug: article.source, iconUrl: null, categoryId: null, health: 'active', language: null },
        title: article.title,
        url: null,
        author: null,
        summary: article.summary,
        imageUrl: null,
        publishedAt: SAMPLE_MOMENT,
        sortAt: SAMPLE_MOMENT,
        firstSeenAt: SAMPLE_MOMENT,
        hasFullContent: false,
        isLinkOnly: false,
        discussionUrl: null,
        isRead: false,
    };
}

export function sampleRowTime(article: SampleArticle): RowTime {
    return { label: article.time, dateTime: SAMPLE_MOMENT, full: article.time };
}

// Another view that has the story: its category's, or from there All Items. News has none.
export function otherViewOf(article: SampleArticle, view: SampleView): SampleView['key'] | null {
    if (view.key !== 'all')
        return 'all';

    return SAMPLE_VIEWS.find(({ name }) => name === article.category)?.key ?? null;
}

// What the live line says when a view comes to the front: "Football: 2 unread, from Half Time and Tap-In and Tea."
export function viewSummary(view: SampleView): string {
    const sources = [...new Set(view.articles.slice(0, view.unread).map((article) => article.source))];
    const last = sources.pop();

    return `${view.name}: ${view.unread} unread, from ${sources.length ? `${sources.join(', ')} and ` : ''}${last}.`;
}
