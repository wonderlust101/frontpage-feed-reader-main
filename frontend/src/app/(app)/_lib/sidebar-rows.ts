// The sidebar's rows as plain data, from the reader's lists: the categories in the sort with their feeds, the pins, the
// "Saved" flash, Move to category ›'s list, and how a row finds its category or feed.

import { UNCATEGORIZED, type PinTarget, type Subscription } from '@frontpage/shared';
import type { SearchSource } from '@/components/app-shell/search/search-results';
import { rowId, type ShellCategory } from '@/components/app-shell/nav-entries';
import { feedInitial } from '@/components/ui/feed-tile';
import type { HealthMarkState } from '@/components/ui/health-mark';
import { fieldOrNone } from '@/features/categories/fields';
import { readerShellCategories, UNCATEGORIZED_NAME, type ReaderCategoriesState, type ReaderCategory } from '@/features/categories/reader-categories';
import { sortedFeeds, sortedRows, type SidebarSort } from '@/features/categories/sidebar-sort';
import { pinnedOrder, type PinEntry } from '@/features/pins/pins';
import type { FeedDestination } from '@/features/subscriptions/reader-subscriptions';
import { readerCategoryHref, readerFeedHref } from '@/lib/routes';
import { attentionLabel, feedStatus, needsAttention } from './feed-status';
import type { ShownFlash } from './sidebar-store';

export interface ShellRows {
    categories: ShellCategory[];
    pinned: ShellCategory[];
    shownCategories: ReaderCategory[];
}

interface BrokenFeeds { count: number; state: HealthMarkState }

export interface ShellRowsSource {
    state: ReaderCategoriesState;
    feeds: Subscription[];
    pinEntries: PinEntry[];
    sort: SidebarSort;
    // Uncategorized's row stays with no feeds, at 0 (useKeepsUncategorized).
    keepsUncategorized: boolean;
}

// One search entry per feed: it opens the feed, and its category's name says where it lives (blank until that category loads).
export function feedSearchSources(feeds: Subscription[], categories: ReaderCategory[]): SearchSource[] {
    const byId = new Map(categories.map((category) => [category.id, category]));

    return feeds.map((feed) => {
        const category = feed.categoryId ? byId.get(feed.categoryId) : undefined;

        return {
            href: readerFeedHref(feed.slug),
            name: feed.title,
            detail: feed.categoryId ? (category?.name ?? '') : UNCATEGORIZED_NAME,
            // Blank, as the detail is, until the category loads.
            categoryHref: feed.categoryId ? (category ? readerCategoryHref(category.slug) : '') : readerCategoryHref(UNCATEGORIZED),
            // The sidebar's tile for the feed: its category's colour, under its icon.
            color: fieldOrNone(category?.color).color,
            iconUrl: feed.iconUrl,
        };
    });
}

// The sidebar's rows: the categories in the sort, each with its feeds (A–Z, or most unread first), and the pins.
export function shellRows({ state, feeds, pinEntries, sort, keepsUncategorized }: ShellRowsSource): ShellRows {
    const shellState = state.uncategorized || !keepsUncategorized ? state : { ...state, uncategorized: { unread: 0 } };
    const feedUnread = new Map(state.feeds.map((count) => [count.feedId, count.unread]));
    const categoriesById = new Map(state.categories.map((category) => [category.id, category]));
    const feedsById = new Map(feeds.map((feed) => [feed.id, feed]));
    // Each category's feeds and broken ones, counted as the feeds are filed, by the category's id: Uncategorized's too
    // (UNCATEGORIZED), so its feeds list under it as a category's do.
    const feedsByCategory = new Map<string, ShellCategory[]>();
    const healthByCategory = new Map<string, BrokenFeeds>();

    // A feed wears its category's field, with its own unread count; a broken one its mark and pill words.
    function feedRow(feed: Subscription): ShellCategory {
        const field = fieldOrNone(feed.categoryId && categoriesById.get(feed.categoryId)?.color);
        const count = feedUnread.get(feed.feedId) ?? 0;
        const row = {
            id: feed.feedId,
            href: readerFeedHref(feed.slug),
            name: feed.title,
            color: field.color,
            count,
            tile: feedInitial(feed.title),
            iconUrl: feed.iconUrl,
        };
        const status = needsAttention(feed) && feedStatus(feed);

        return status ? { ...row, health: { state: status.mark, label: status.pill } } : row;
    }

    for (const { feed } of sortedFeeds(feeds.map((feed) => ({ feed, name: feed.title, unread: feedUnread.get(feed.feedId) ?? 0 })), sort)) {
        const row = feedRow(feed);
        const key = feed.categoryId ?? UNCATEGORIZED;
        const rows = feedsByCategory.get(key);
        const broken = healthByCategory.get(key);

        if (rows)
            rows.push(row);
        else
            feedsByCategory.set(key, [row]);

        if (row.health)
            healthByCategory.set(key, { count: (broken?.count ?? 0) + 1, state: worse(broken?.state, row.health.state) });
    }

    const shownCategories = sortedRows(shellState.categories, sort);
    const categories = readerShellCategories({ ...shellState, categories: shownCategories }).map((entry) => ({
        ...entry,
        feeds: feedsByCategory.get(rowId(entry)) ?? [],
        health: categoryHealth(healthByCategory.get(rowId(entry))),
    }));
    // A pinned category unfolds to its feeds, as it does among the categories.
    const pinned = pinnedOrder(pinEntries).flatMap((pin): ShellCategory[] => {
        const category = pin.type === 'category' ? categoriesById.get(pin.id) : undefined;
        const feed = pin.type === 'feed' ? feedsById.get(pin.id) : undefined;

        if (category) {
            const { color } = fieldOrNone(category.color);
            const health = categoryHealth(healthByCategory.get(category.id));
            const feeds = feedsByCategory.get(category.id) ?? [];

            return [{ id: category.id, href: readerCategoryHref(category.slug), name: category.name, color, count: category.unread, feeds, health }];
        }

        return feed ? [feedRow(feed)] : [];
    });

    return { categories, pinned, shownCategories };
}

// The id of the category a page opens: a feed's own (Uncategorized too), unless the feed is pinned (its pin is the row
// marked as the page).
export function openedCategory(pathname: string, feeds: Subscription[]): string | null {
    const shown = feeds.find((feed) => readerFeedHref(feed.slug) === pathname);

    return shown?.pinPosition === null ? (shown.categoryId ?? UNCATEGORIZED) : null;
}

// The row just saved says so, wherever it shows (a pinned feed's row under its category too, and so that category's
// row), with a drop's Undo; `end` takes the flash away. Every other row stays the same object, so it doesn't redraw.
export function markSaved(rows: ShellCategory[], saved: ShownFlash | null, end: (id: string) => void): ShellCategory[] {
    return rows.map((row) => {
        const feeds = row.feeds && markSaved(row.feeds, saved, end);
        const id = rowId(row);
        const isSaved = id === saved?.id || Boolean(saved?.others?.includes(id));
        const hasSavedFeed = feeds?.some((feed, index) => feed !== row.feeds?.[index]);
        const undo = isSaved && saved?.undo;
        const rowUndo = undo ? { onUndo: () => (undo(), end(id)), onEnd: () => end(id), since: saved.since } : undefined;

        return isSaved || hasSavedFeed ? { ...row, saved: isSaved ? saved?.word : undefined, undo: rowUndo, feeds } : row;
    });
}

// Move to category › lists the categories as the sidebar groups them, a rule between: the pinned ones (`pins` in pin
// order), then Uncategorized and the rest in the sort. Settings keeps its own list, Uncategorized last.
export function sidebarDestinations(destinations: FeedDestination[], pins: PinEntry[], shownCategories: ReaderCategory[]): FeedDestination[] {
    const byId = new Map(destinations.map((destination) => [destination.id, destination]));

    return [
        pins.flatMap((pin) => (pin.type === 'category' ? [pin.id] : [])),
        [null, ...shownCategories.flatMap((category) => (category.pinPosition === null ? [category.id] : []))],
    ]
        // One with no destination (a pin whose category isn't listed) drops out first, so an empty group draws no rule.
        .map((ids) => ids.flatMap((id) => byId.get(id) ?? []))
        .filter((group) => group.length > 0)
        .flatMap((group, groupIndex) => group.map((destination, index) => ({ ...destination, startsGroup: groupIndex > 0 && index === 0 })));
}

// How a row finds its category or feed, by href: every row asks, so a scan of a thousand feeds each time would add up.
export interface SidebarLookups {
    category: (row: ShellCategory) => ReaderCategory | undefined;
    feed: (row: ShellCategory) => Subscription | undefined;
    pinTarget: (row: ShellCategory) => PinTarget | null;
}

export function sidebarLookups(categories: ReaderCategory[], feeds: Subscription[]): SidebarLookups {
    const categoriesByHref = new Map(categories.map((category) => [readerCategoryHref(category.slug), category]));
    const feedsByHref = new Map(feeds.map((feed) => [readerFeedHref(feed.slug), feed]));
    const category = (row: ShellCategory) => categoriesByHref.get(row.href);
    const feed = (row: ShellCategory) => feedsByHref.get(row.href);

    return {
        category,
        feed,
        pinTarget: (row) => {
            const asCategory = category(row);
            const asFeed = asCategory ? undefined : feed(row);

            return asCategory ? { type: 'category', id: asCategory.id } : asFeed ? { type: 'feed', id: asFeed.id } : null;
        },
    };
}

// A category's mark: the worst of its broken feeds (dead over failing), and how many there are.
function categoryHealth(broken: BrokenFeeds | undefined): ShellCategory['health'] {
    return broken && { state: broken.state, label: attentionLabel({ count: broken.count, needsReader: broken.state === 'failing' || broken.state === 'dead' }) };
}

// A category's one mark is its worst feed's: red as soon as one needs the reader.
const BY_CONCERN: HealthMarkState[] = ['passing', 'unreachable', 'failing', 'dead'];

function worse(a: HealthMarkState | undefined, b: HealthMarkState): HealthMarkState {
    return a && BY_CONCERN.indexOf(a) > BY_CONCERN.indexOf(b) ? a : b;
}
