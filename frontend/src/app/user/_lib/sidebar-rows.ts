// The sidebar's rows as plain data, from the reader's lists: the categories in the sort with their feeds, the pins, the
// "Saved" flash, Move to category ›'s list, and how a row finds its category or feed.

import { UNCATEGORIZED, type PinTarget, type Subscription } from '@frontpage/shared';
import type { SearchSource } from '@/components/app-shell/search/search-results';
import type { ShellCategory } from '@/components/app-shell/nav-entries';
import { feedInitial } from '@/components/ui/feed-tile';
import { fieldOrNone } from '@/features/categories/fields';
import { readerShellCategories, UNCATEGORIZED_NAME, type ReaderCategoriesState, type ReaderCategory } from '@/features/categories/reader-categories';
import { sortedFeeds, sortedRows, type SidebarSort } from '@/features/categories/sidebar-sort';
import { pinnedOrder, type PinEntry } from '@/features/pins/pins';
import type { FeedDestination } from '@/features/subscriptions/reader-subscriptions';
import { readerCategoryHref, readerFeedHref } from '@/lib/routes';
import { attentionLabel, feedStatus, needsAttention } from './feed-status';
import type { SavedFlash } from './sidebar-store';

export interface ShellRows {
    categories: ShellCategory[];
    pinned: ShellCategory[];
    shownCategories: ReaderCategory[];
}

interface BrokenFeeds {
    count: number;
    state: 'failing' | 'dead';
}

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
            href: readerFeedHref(feed.feedId),
            name: feed.title,
            detail: feed.categoryId ? (category?.name ?? '') : UNCATEGORIZED_NAME,
            categoryHref: readerCategoryHref(feed.categoryId ?? UNCATEGORIZED),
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
    // Each category's feeds and broken ones, counted as the feeds are filed, by the category's href: Uncategorized's
    // too, so its feeds list under it as a category's do.
    const feedsByCategory = new Map<string, ShellCategory[]>();
    const healthByCategory = new Map<string, BrokenFeeds>();

    // A feed wears its category's field, with its own unread count; a broken one its mark and pill words.
    function feedRow(feed: Subscription): ShellCategory {
        const field = fieldOrNone(feed.categoryId && categoriesById.get(feed.categoryId)?.color);
        const count = feedUnread.get(feed.feedId) ?? 0;
        const row = { href: readerFeedHref(feed.feedId), name: feed.title, color: field.color, count, tile: feedInitial(feed.title), iconUrl: feed.iconUrl };
        const status = needsAttention(feed) && feedStatus(feed);

        return status ? { ...row, health: { state: feed.health === 'dead' ? 'dead' : 'failing', label: status.pill } } : row;
    }

    for (const { feed } of sortedFeeds(feeds.map((feed) => ({ feed, name: feed.title, unread: feedUnread.get(feed.feedId) ?? 0 })), sort)) {
        const row = feedRow(feed);
        const key = readerCategoryHref(feed.categoryId ?? UNCATEGORIZED);
        const rows = feedsByCategory.get(key);
        const broken = healthByCategory.get(key);

        if (rows)
            rows.push(row);
        else
            feedsByCategory.set(key, [row]);

        if (row.health)
            healthByCategory.set(key, { count: (broken?.count ?? 0) + 1, state: broken?.state === 'dead' || feed.health === 'dead' ? 'dead' : 'failing' });
    }

    const shownCategories = sortedRows(shellState.categories, sort);
    const categories = readerShellCategories({ ...shellState, categories: shownCategories }).map((entry) => ({
        ...entry,
        feeds: feedsByCategory.get(entry.href) ?? [],
        health: categoryHealth(healthByCategory.get(entry.href)),
    }));
    // A pinned category unfolds to its feeds, as it does among the categories.
    const pinned = pinnedOrder(pinEntries).flatMap((pin): ShellCategory[] => {
        const category = pin.type === 'category' ? categoriesById.get(pin.id) : undefined;
        const feed = pin.type === 'feed' ? feedsById.get(pin.id) : undefined;

        if (category) {
            const href = readerCategoryHref(category.id);
            const { color } = fieldOrNone(category.color);
            const health = categoryHealth(healthByCategory.get(href));

            return [{ href, name: category.name, color, count: category.unread, feeds: feedsByCategory.get(href) ?? [], health }];
        }

        return feed ? [feedRow(feed)] : [];
    });

    return { categories, pinned, shownCategories };
}

// The category a page opens: a feed's own (Uncategorized too), unless the feed is pinned (its pin is the row marked as
// the page).
export function openedCategory(pathname: string, feeds: Subscription[]): string | null {
    const shown = feeds.find((feed) => readerFeedHref(feed.feedId) === pathname);

    return shown?.pinPosition === null ? readerCategoryHref(shown.categoryId ?? UNCATEGORIZED) : null;
}

// The row just saved says so, wherever it shows (a pinned feed's row under its category too, and so that category's
// row), with a drop's Undo; `end` takes the flash away. Every other row stays the same object, so it doesn't redraw.
export function markSaved(rows: ShellCategory[], saved: SavedFlash | null, end: (href: string) => void): ShellCategory[] {
    return rows.map((row) => {
        const feeds = row.feeds && markSaved(row.feeds, saved, end);
        const isSaved = row.href === saved?.href || Boolean(saved?.others?.includes(row.href));
        const hasSavedFeed = feeds?.some((feed, index) => feed !== row.feeds?.[index]);
        const undo = isSaved && saved?.undo;
        const rowUndo = undo ? { onUndo: () => (undo(), end(row.href)), onEnd: () => end(row.href) } : undefined;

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
    const categoriesByHref = new Map(categories.map((category) => [readerCategoryHref(category.id), category]));
    const feedsByHref = new Map(feeds.map((feed) => [readerFeedHref(feed.feedId), feed]));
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
    return broken && { state: broken.state, label: attentionLabel(broken.count) };
}
