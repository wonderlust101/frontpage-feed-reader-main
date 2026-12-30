// What Settings › Subscriptions shows, as plain data: the URL's view, filters and sort, the rows they pick, and the
// selection rules. Search and sort run in the browser over the loaded lists (at most 100 categories and 2000 feeds).

import { MAX_SUBSCRIPTION_BATCH, UNCATEGORIZED, type FeedHealth, type Subscription } from '@frontpage/shared';
import { needsAttention } from '@/app/(app)/_lib/feed-status';
import { UNCATEGORIZED_NAME, type ReaderCategory } from '@/features/categories/reader-categories';
import { categoryKey, feedKey } from './focus-library-row';
import { plural } from '../../_lib/plural';

export type ManagerView = 'all' | 'categories' | 'feeds';

export const VIEW_NAMES: Record<ManagerView, string> = { all: 'All', categories: 'Categories', feeds: 'Feeds' };

export type StatusFilter = 'all' | 'pinned' | 'attention';

export type ManagerSort = 'order' | 'name' | 'feeds' | 'unread' | 'category' | 'subscribed' | 'status';

type SortDirection = 'asc' | 'desc';

// What the URL holds, so Back and Forward move between views and a link can open the Feeds view filtered. `category`
// is a category id, UNCATEGORIZED, or null for all. `feed` is a subscription id to open on and
// `into` a category id to move feeds into (the page's note); both are read, never written back.
export interface ManagerQuery {
    view: ManagerView;
    feed: string | null;
    into: string | null;
    category: string | null;
    status: StatusFilter;
    sort: ManagerSort;
    direction: SortDirection;
}

// A category and the feeds under it in All Items; `category` null is Uncategorized.
export interface LibraryGroup { category: ReaderCategory | null; feeds: Subscription[]; feedCount: number }

// A row of the Categories view.
export interface CategoryRow { category: ReaderCategory; feedCount: number }

export type SelectionKind = 'none' | 'feeds' | 'categories';

export interface SelectionSummary {
    kind: SelectionKind;
    categories: ReaderCategory[];
    feeds: Subscription[];
    // In All, the one category every picked feed is in, by name, when there is one (a heading's box picks its feeds).
    group?: string;
}

// Each view's sorts, its default first.
export const VIEW_SORTS: Record<ManagerView, ManagerSort[]> = {
    all: ['order', 'name'],
    categories: ['order', 'name', 'feeds', 'unread'],
    feeds: ['name', 'category', 'subscribed', 'status'],
};

// How the sort control names each sort.
export const SORT_LABELS: Record<ManagerSort, string> = {
    order: 'Your order',
    name: 'Name A–Z',
    feeds: 'Most feeds',
    unread: 'Most unread',
    category: 'Category',
    subscribed: 'Newest first',
    status: 'Status',
};

// Which way a sort runs before the reader turns it around: the newest, the fullest and the unreadest first.
const NATURAL_DIRECTION: Record<ManagerSort, SortDirection> = {
    order: 'asc',
    name: 'asc',
    feeds: 'desc',
    unread: 'desc',
    category: 'asc',
    subscribed: 'desc',
    status: 'asc',
};

const VIEWS: ManagerView[] = ['all', 'categories', 'feeds'];

const STATUS_FILTERS: StatusFilter[] = ['all', 'pinned', 'attention'];

// Feeds that need the reader: the failing ones first, worst first.
const HEALTH_RANK: Record<FeedHealth, number> = { dead: 0, error: 1, stale: 2, active: 3 };

const NAME_ORDER = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });

// Unknown values fall back to the defaults, so an old or edited link still opens something sensible.
export function parseManagerQuery(params: { get: (name: string) => string | null }): ManagerQuery {
    const view = VIEWS.find((candidate) => candidate === params.get('view')) ?? 'all';
    const sort = VIEW_SORTS[view].find((candidate) => candidate === params.get('sort')) ?? VIEW_SORTS[view][0] ?? 'order';
    const dir = params.get('dir');
    const direction: SortDirection = dir === 'asc' || dir === 'desc' ? dir : NATURAL_DIRECTION[sort];
    const isFeeds = view === 'feeds';

    return {
        view,
        feed: isFeeds ? params.get('feed') : null,
        into: isFeeds ? params.get('into') : null,
        category: isFeeds ? params.get('category') : null,
        status: isFeeds ? (STATUS_FILTERS.find((candidate) => candidate === params.get('status')) ?? 'all') : 'all',
        sort,
        direction,
    };
}

// The query as URL search params, defaults left out so the plain page stays /settings/subscriptions.
export function managerSearch(query: ManagerQuery): '' | `?${string}` {
    const params = new URLSearchParams();
    const defaultSort = VIEW_SORTS[query.view][0];

    if (query.view !== 'all')
        params.set('view', query.view);

    if (query.category)
        params.set('category', query.category);

    if (query.status !== 'all')
        params.set('status', query.status);

    if (query.sort !== defaultSort)
        params.set('sort', query.sort);

    if (query.direction !== NATURAL_DIRECTION[query.sort])
        params.set('dir', query.direction);

    const search = params.toString();

    return search ? `?${search}` : '';
}

// Picking a column sorts by it the natural way; picking it again turns it around.
export function sortBy(query: ManagerQuery, sort: ManagerSort): ManagerQuery {
    const direction = query.sort === sort && query.direction === NATURAL_DIRECTION[sort] ? flip(NATURAL_DIRECTION[sort]) : NATURAL_DIRECTION[sort];

    return { ...query, sort, direction };
}

// The Feeds view: each feed once, by the search (its title, its own title, its address or its category's name), the
// filters and the sort.
export function feedRows(feeds: Subscription[], categories: ReaderCategory[], query: ManagerQuery, search: string): Subscription[] {
    const names = new Map(categories.map((category) => [category.id, category.name]));
    const rows = feeds.filter(
        (feed) =>
            (matchesFeed(feed, search) || matches(feed.categoryId === null ? UNCATEGORIZED_NAME : (names.get(feed.categoryId) ?? ''), search)) &&
            (query.category === null || (feed.categoryId ?? UNCATEGORIZED) === query.category) &&
            (query.status !== 'pinned' || feed.pinPosition !== null) &&
            (query.status !== 'attention' || needsAttention(feed)),
    );

    return rows.sort((a, b) => sign(query) * compareFeeds(a, b, query.sort, names) || byTitle(a, b));
}

// The Categories view: each category with how many feeds it holds; a search finds it by its name or a feed it holds.
export function categoryRows(categories: ReaderCategory[], feeds: Subscription[], query: ManagerQuery, search: string): CategoryRow[] {
    const counts = feedCounts(feeds);
    const holdsMatch = new Set(search.trim() === '' ? [] : feeds.filter((feed) => matchesFeed(feed, search)).map((feed) => feed.categoryId));
    const rows = categories
        .filter((category) => matches(category.name, search) || holdsMatch.has(category.id))
        .map((category) => ({ category, feedCount: counts.get(category.id) ?? 0 }));

    return rows.sort((a, b) => sign(query) * compareCategories(a, b, query.sort) || a.category.position - b.category.position);
}

// All Items: categories in the chosen order with their feeds A–Z, Uncategorized last. With a search, a category shows
// when its name matches (with all its feeds) or when some of its feeds do (with just those).
export function libraryGroups(categories: ReaderCategory[], feeds: Subscription[], query: ManagerQuery, search: string): LibraryGroup[] {
    const byCategory = Map.groupBy([...feeds].sort(byTitle), (feed) => feed.categoryId);
    const ordered = [...categories].sort((a, b) => sign(query) * (query.sort === 'name' ? NAME_ORDER.compare(a.name, b.name) : a.position - b.position));
    const isSearching = search.trim() !== '';

    return [...ordered, null].flatMap((category) => {
        const all = byCategory.get(category?.id ?? null) ?? [];
        const nameMatches = category !== null && matches(category.name, search);
        const shown = nameMatches || !isSearching ? all : all.filter((feed) => matchesFeed(feed, search));
        // Uncategorized is no category of the reader's: it shows only while it holds feeds.
        const isHidden = shown.length === 0 && (category === null || (isSearching && !nameMatches));

        return isHidden ? [] : [{ category, feeds: shown, feedCount: all.length }];
    });
}

export function feedCounts(feeds: Subscription[]): Map<string | null, number> {
    const counts = new Map<string | null, number>();

    for (const feed of feeds)
        counts.set(feed.categoryId, (counts.get(feed.categoryId) ?? 0) + 1);

    return counts;
}

// What is selected, from keys that still exist: a row deleted in another tab drops out, the rest stay selected.
// A view picks one kind (a change of view lets the selection go), so feeds never mix with categories.
export function summarizeSelection(selected: ReadonlySet<string>, categories: ReaderCategory[], feeds: Subscription[], view: ManagerView): SelectionSummary {
    const pickedCategories = categories.filter((category) => selected.has(categoryKey(category.id)));
    const pickedFeeds = feeds.filter((feed) => selected.has(feedKey(feed.id)));
    const kind: SelectionKind = pickedCategories.length > 0 ? 'categories' : pickedFeeds.length > 0 ? 'feeds' : 'none';

    const groupIds = new Set(pickedFeeds.map((feed) => feed.categoryId));
    const [groupId] = groupIds;
    const group = view === 'all' && kind === 'feeds' && groupIds.size === 1 ? (categories.find((category) => category.id === groupId)?.name ?? UNCATEGORIZED_NAME) : undefined;

    return { kind, categories: pickedCategories, feeds: pickedFeeds, ...(group === undefined ? {} : { group }) };
}

// "2 feeds selected", "2 feeds in Design selected", "1 category selected", "1 category, 2 feeds selected".
export function selectionLabel({ categories, feeds, group }: SelectionSummary): string {
    if (group !== undefined)
        return `${plural(feeds.length, 'feed', 'feeds')} in ${group} selected`;

    const parts = [
        ...(categories.length > 0 ? [plural(categories.length, 'category', 'categories')] : []),
        ...(feeds.length > 0 ? [plural(feeds.length, 'feed', 'feeds')] : []),
    ];

    return `${parts.join(', ')} selected`;
}

// What narrows the list, as the selection bar names it while it covers the search: the search in quotes, then Feeds'
// category and status filters (`categoryNames` by the filter's value).
export function filterNames(query: ManagerQuery, search: string, categoryNames: ReadonlyMap<string, string>): string[] {
    const term = search.trim();

    return [
        ...(term ? [`“${term}”`] : []),
        ...(query.category === null ? [] : [categoryNames.get(query.category) ?? query.category]),
        ...(query.status === 'all' ? [] : [query.status === 'pinned' ? 'Pinned' : 'Needs attention']),
    ];
}

// Why the toolbar's actions for feeds aren't on offer, or null when they are.
export function batchLimitHint({ feeds }: SelectionSummary): string | null {
    if (feeds.length <= MAX_SUBSCRIPTION_BATCH)
        return null;

    return `You can move or unsubscribe from up to ${MAX_SUBSCRIPTION_BATCH.toLocaleString('en')} feeds at a time. Deselect a few to carry on.`;
}

// Each view's rows; the other views' are empty.
interface ViewRows { groups: LibraryGroup[]; categoryList: CategoryRow[]; feedList: Subscription[] }

// The row keys on screen in a view, in order (only that view's rows are given). All's are its feeds: a heading's box
// picks its group, and categories are picked in the Categories view.
export function shownRowKeys(view: ManagerView, rows: ViewRows): string[] {
    switch (view) {
        case 'all':
            return rows.groups.flatMap((group) => group.feeds.map((feed) => feedKey(feed.id)));
        case 'categories':
            return rows.categoryList.map((row) => categoryKey(row.category.id));
        case 'feeds':
            return rows.feedList.map((feed) => feedKey(feed.id));
    }
}

// How much a view lists ("12 feeds · 3 categories"), and once a search or filter narrows it, out of how many ("2 of 5 feeds").
export function listCountLabel(view: ManagerView, rows: ViewRows, totals: { categories: number; feeds: number }, isNarrowed: boolean): string {
    const countOf = (shown: number, total: number, one: string, many: string) => (isNarrowed ? `${shown.toLocaleString('en')} of ${plural(total, one, many)}` : plural(shown, one, many));

    switch (view) {
        case 'all':
            return `${countOf(rows.groups.reduce((total, group) => total + group.feeds.length, 0), totals.feeds, 'feed', 'feeds')} · ${countOf(rows.groups.filter((group) => group.category).length, totals.categories, 'category', 'categories')}`;
        case 'categories':
            return countOf(rows.categoryList.length, totals.categories, 'category', 'categories');
        case 'feeds':
            return countOf(rows.feedList.length, totals.feeds, 'feed', 'feeds');
    }
}

// Why a search found a feed when nothing its row shows (`shown`: its name, site and tag) matches: the feed's own title,
// or its address. A row then says so, so a bulk action never catches a row by surprise.
export function feedSearchNote(feed: Subscription, search: string, shown: string[]): string | null {
    if (search.trim() === '' || shown.some((text) => matches(text, search)))
        return null;

    if (matches(feed.feedTitle, search))
        return `Matches the feed’s own title, “${feed.feedTitle}”`;

    return matches(feed.url, search) ? 'Matches its address' : null;
}

// A category a search found by the feeds it holds (not by its name) names the first of them, and how many more.
export function categorySearchNote(category: ReaderCategory, feeds: Subscription[], search: string): string | null {
    if (search.trim() === '' || matches(category.name, search))
        return null;

    const [first, ...more] = feeds.filter((feed) => feed.categoryId === category.id && matchesFeed(feed, search));

    if (!first)
        return null;

    return more.length > 0 ? `Holds “${first.title}” and ${more.length.toLocaleString('en')} more` : `Holds “${first.title}”`;
}

function matches(text: string, search: string): boolean {
    const needle = search.trim().toLowerCase();

    return !needle || text.toLowerCase().includes(needle);
}

function matchesFeed(feed: Subscription, search: string): boolean {
    return matches(feed.title, search) || matches(feed.feedTitle, search) || matches(feed.url, search);
}

function compareFeeds(a: Subscription, b: Subscription, sort: ManagerSort, names: Map<string, string>): number {
    switch (sort) {
        case 'name':
            return byTitle(a, b);
        case 'category':
            return compareCategory(a.categoryId, b.categoryId, names);
        case 'subscribed':
            return a.createdAt.localeCompare(b.createdAt);
        case 'status':
            return HEALTH_RANK[a.health] - HEALTH_RANK[b.health];
        default:
            return 0;
    }
}

function compareCategories(a: CategoryRow, b: CategoryRow, sort: ManagerSort): number {
    switch (sort) {
        case 'name':
            return NAME_ORDER.compare(a.category.name, b.category.name);
        case 'feeds':
            return a.feedCount - b.feedCount;
        case 'unread':
            return a.category.unread - b.category.unread;
        default:
            return a.category.position - b.category.position;
    }
}

// Uncategorized goes after every named category.
function compareCategory(a: string | null, b: string | null, names: Map<string, string>): number {
    if (a === b)
        return 0;

    if (a === null || b === null)
        return a === null ? 1 : -1;

    return NAME_ORDER.compare(names.get(a) ?? '', names.get(b) ?? '');
}

function byTitle(a: Subscription, b: Subscription): number {
    return NAME_ORDER.compare(a.title, b.title);
}

// The main comparison runs the chosen way; ties keep their own order (A–Z, or the reader's).
function sign(query: ManagerQuery): number {
    return query.direction === 'desc' ? -1 : 1;
}

function flip(direction: SortDirection): SortDirection {
    return direction === 'asc' ? 'desc' : 'asc';
}
