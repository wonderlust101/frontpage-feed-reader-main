'use client';

// Settings › Subscriptions: three views of the same rows. What the reader looks at lives in the URL; what they select
// lives in the store, keyed by row, so a row deleted in another tab drops out and the rest stay selected.

import { UNCATEGORIZED, type Subscription } from '@frontpage/shared';
import { useQuery } from '@tanstack/react-query';
import type { Route } from 'next';
import { useRouter, useSearchParams } from 'next/navigation';
import { use, useDeferredValue, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { needsAttention } from '@/app/(app)/_lib/feed-status';
import { focusHeadingIfLost } from '@/app/(app)/_lib/focus-page-heading';
import { focusWhenShown } from '@/app/(app)/_lib/focus-when-shown';
import { useTryAgain } from '@/components/feedback/hooks/use-try-again';
import { fieldOrNone } from '@/features/categories/fields';
import { UNCATEGORIZED_NAME } from '@/features/categories/reader-categories';
import { unreadByFeed } from '@/features/categories/unread-by-feed';
import type { ScopeIds } from '@/features/items/items-query';
import { preferencesQuery } from '@/features/preferences/preferences-query';
import { useRowMotion } from '@/lib/hooks/use-row-motion';
import { useSayCount } from '@/lib/hooks/use-say-count';
import { SUBSCRIPTIONS_PAGE } from '@/lib/routes';
import {
    categoryRows,
    feedCounts,
    feedRows,
    filterNames,
    libraryGroups,
    managerSearch,
    parseManagerQuery,
    selectionLabel,
    shownRowKeys,
    summarizeSelection,
    type ManagerQuery,
    type ManagerView,
} from '../_lib/manager-view';
import { categoryKey, feedKey, focusLibraryRow } from '../_lib/focus-library-row';
import { layoutSources, resolveLayout, StartLayoutContext } from '../../../_lib/resolve-layout';
import { useScreenLibrary } from '../../../_lib/shared-library';
import { plural } from '../../_lib/plural';
import { SettingsStoreProvider, useSettings, useSettingsStore } from '../_lib/settings-store';
import { useManagerRename } from '../_hooks/use-manager-rename';
import { useManagerRowActions } from '../_hooks/use-manager-row-actions';
import { useSelectMode } from '../_hooks/use-select-mode';
import { useTourJob } from '../_hooks/use-tour-job';
import { AllItemsView } from './all-items-view';
import { CategoriesList } from './categories-list';
import { FeedsList } from './feeds-list';
import type { RowKit } from './row-kit';
import { ManagerDialogs } from './manager-dialogs';
import { ManagerHeader } from './manager-header';
import { EmptyCategories, EmptyFeeds, EmptyLibrary, LoadFailed, NoResults, type FailedList } from './manager-notices';
import { ManagerSkeleton } from './manager-skeleton';
import { ManagerTabs } from './manager-tabs';
import { MoveNote } from './move-note';
import { FeedFilters, SortSelect, ViewSortButton } from './manager-toolbar';
import { ManagerTools } from './manager-tools';
import { ListHead } from './list-head';
import { ROW_KEYS_HINT, ROW_KEYS_HINT_ID } from '../_hooks/use-row-keys';

// The page's UI state lives in a store made here, for as long as the page is mounted (and while Next keeps it hidden),
// as the state it replaces did. A link to other rows than the reader left here starts it anew: their search could hide
// those rows, and a tick out of sight would be moved or unsubscribed with them.
export function SubscriptionsManager() {
    const address = useSearchParams().toString();
    const leftAt = useRef(address);
    const [visit, setVisit] = useState(0);
    const comeBack = useEffectEvent(() => {
        if (leftAt.current !== address)
            setVisit(visit + 1);
    });
    const leave = useEffectEvent(() => {
        leftAt.current = address;
    });

    useLayoutEffect(() => {
        comeBack();

        return () => leave();
    }, []);

    return (
        <SettingsStoreProvider key={visit}>
            <Manager />
        </SettingsStoreProvider>
    );
}

function Manager() {
    const headingRef = useRef<HTMLHeadingElement>(null);
    // The shell's library, with focus landing on this page's rows after a change.
    const library = useScreenLibrary({
        categories: (ids) => focusLibraryRow(...ids.map((id) => categoryKey(id))),
        feeds: (feeds) => focusLibraryRow(...feeds.map((feed) => feedKey(feed.id))),
        home: () => headingRef.current?.focus(),
    });
    const { categories, subscriptions } = library;
    const router = useRouter();
    const { data: preferences } = useQuery(preferencesQuery);
    const startLayout = use(StartLayoutContext);
    const query = parseManagerQuery(useSearchParams());
    const settings = useSettingsStore();
    const { actions } = settings.getState();
    const { search, selected, isSelecting, isCreating, announcement } = useSettings(
        useShallow((state) => ({
            search: state.search,
            isCreating: state.isCreating,
            selected: state.selected,
            isSelecting: state.isSelecting,
            announcement: state.announcement,
        })),
    );
    // Typing stays quick in a long library: the rows follow a moment behind.
    const deferredSearch = useDeferredValue(search);

    const allCategories = categories.state.categories;
    const feeds = subscriptions.state.subscriptions;
    const summary = summarizeSelection(selected, allCategories, feeds, query.view);
    const counts = feedCounts(feeds);
    const isSearching = deferredSearch.trim() !== '';
    // Moving a category up or down only means something while the rows show the reader's own order, all of it.
    const isInOrder = query.sort === 'order' && query.direction === 'asc' && !isSearching;
    const { destinations } = library;
    const failedLists: FailedList[] = [
        ...(subscriptions.state.status === 'error' ? ['feeds' as const] : []),
        ...(categories.state.status === 'error' ? ['categories' as const] : []),
    ];
    const hasFailed = failedLists.length > 0;
    const retry = useTryAgain(hasFailed);
    const { clearSelection, setSelecting } = useSelectMode();
    const { renameForm } = useManagerRename(library);
    const { categoryMenu, feedMenu, togglePin } = useManagerRowActions({ library, isInOrder });

    const groups = query.view === 'all' ? libraryGroups(allCategories, feeds, query, deferredSearch) : [];
    const categoryList = query.view === 'categories' ? categoryRows(allCategories, feeds, query, deferredSearch) : [];
    const feedList = query.view === 'feeds' ? feedRows(feeds, allCategories, query, deferredSearch) : [];
    const shownKeys = shownRowKeys(query.view, { groups, categoryList, feedList });

    useTourJob({
        feeds: subscriptions.state.status === 'ready' && categories.state.status === 'ready' ? feeds : null,
        feedKeys: query.view === 'categories' ? null : shownKeys,
        setSelecting,
        showFeeds: () => router.replace(SUBSCRIPTIONS_PAGE, { scroll: false }),
    });

    const shownSelected = shownKeys.filter((key) => selected.has(key)).length;
    const selectAll = {
        label: { all: 'Select every feed shown', categories: 'Select every category shown', feeds: 'Select every feed shown' }[query.view],
        checked: shownKeys.length > 0 && shownSelected === shownKeys.length,
        mixed: shownSelected > 0 && shownSelected < shownKeys.length,
        onToggle: () => actions.toggleShown(shownKeys),
    };

    function fieldColor(categoryId: string | null): string {
        const category = categoryId === null ? undefined : allCategories.find((entry) => entry.id === categoryId);

        return fieldOrNone(category?.color).color;
    }

    function categoryName(categoryId: string | null): string {
        return allCategories.find((entry) => entry.id === categoryId)?.name ?? UNCATEGORIZED_NAME;
    }

    function setQuery(next: ManagerQuery) {
        router.replace(`${SUBSCRIPTIONS_PAGE}${managerSearch(next)}`, { scroll: false });
    }

    // The reader re-sorting or re-filtering has moved on from the row they arrived at.
    function changeQuery(next: ManagerQuery) {
        actions.setArrived(null);
        setQuery(next);
    }

    function viewHref(view: ManagerView): Route {
        return view === 'all' ? SUBSCRIPTIONS_PAGE : `${SUBSCRIPTIONS_PAGE}?view=${view}`;
    }

    // Feeds filed into the category the note is for end it, as Clear does.
    async function moveFeeds(moving: Subscription[], categoryId: string | null) {
        // The reader may have left the page while it saved.
        if (await subscriptions.move(moving, categoryId) && categoryId === query.into && window.location.pathname === SUBSCRIPTIONS_PAGE)
            setQuery(query);
    }

    // Each feed's unread count and every row's layout, read once from the lists the cache holds.
    const unread = unreadByFeed(categories.state);
    const sources = layoutSources({ categories: categories.state, subscriptions: subscriptions.state, preferences }, startLayout);
    const layoutOf = (scope: ScopeIds) => resolveLayout(scope, sources);
    const kit: RowKit = { renameForm, categoryMenu, feedMenu, fieldColor, categoryName, unreadOf: (feedId) => unread.get(feedId) ?? 0, layoutOf, destinations };

    const filterCategories = destinations.map((destination) => ({ value: destination.id ?? UNCATEGORIZED, name: destination.name }));
    const categoryNames = new Map(filterCategories.map((category) => [category.value, category.name]));
    const narrowedBy = query.view === 'feeds' ? filterNames(query, '', categoryNames) : [];
    const noResults = (
        <NoResults
            search={deferredSearch}
            filters={narrowedBy}
            rows={query.view === 'categories' ? 'categories' : 'feeds'}
            onClear={() => {
                actions.setSearch('');

                if (narrowedBy.length > 0)
                    changeQuery({ ...query, category: null, status: 'all' });
            }}
        />
    );

    function tryAgain() {
        retry.run(() => Promise.all([failedLists.includes('categories') && categories.reload(), failedLists.includes('feeds') && subscriptions.reload()]).finally(focusHeadingIfLost));
    }

    // The header's form opens.
    function openCreate() {
        actions.setCreating(true);
    }

    function body() {
        // One list alone tells half-truths ("0 feeds" on a category whose feeds didn't load, and in its delete dialog).
        if (hasFailed)
            return null;

        if (isEmptyLibrary)
            return <EmptyLibrary isCreating={isCreating} onCreate={openCreate} />;

        switch (query.view) {
            case 'all':
                return groups.length === 0 ? (
                    noResults
                ) : (
                    <AllItemsView groups={groups} kit={kit} uncategorizedUnread={categories.state.uncategorized?.unread ?? 0} />
                );
            case 'categories':
                if (allCategories.length === 0)
                    return <EmptyCategories isCreating={isCreating} onCreate={openCreate} />;

                return categoryList.length === 0 ? (
                    noResults
                ) : (
                    <CategoriesList rows={categoryList} feeds={feeds} kit={kit} feedsHref={(categoryId) => `${SUBSCRIPTIONS_PAGE}?view=feeds&category=${categoryId}`} />
                );
            case 'feeds':
                if (feedList.length === 0)
                    return isSearching ? noResults : <EmptyFeeds query={query} category={query.category ? categoryNames.get(query.category) : undefined} hasFeeds={feeds.length > 0} hasUncategorized={feeds.some((feed) => feed.categoryId === null)} onShowAll={() => changeQuery({ ...query, category: null, status: 'all' })} />;

                return (
                    <FeedsList rows={feedList} kit={kit} colorOf={(categoryId) => allCategories.find((entry) => entry.id === categoryId)?.color ?? null} />
                );
        }
    }

    // A link with ?feed= opens on that feed: tinted, centred and its "⋯" focused, not selected, so the toolbar stays.
    // The URL then drops it, so a refresh doesn't do it again; an effect event, so the lists changing later don't either.
    const openOnFeed = useEffectEvent((id: string) => {
        const key = feedKey(id);
        const feed = feeds.find((entry) => entry.id === id);

        if (feed) {
            actions.clearSelection();
            actions.setSearch('');
            actions.setArrived(key);
            focusWhenShown([`[data-row-key="${CSS.escape(key)}"] .row-menu-trigger`], {
                onFound: (trigger) => {
                    trigger.closest('[data-row-key]')?.scrollIntoView({ block: 'center' });
                    trigger.focus({ preventScroll: true });
                },
            });
            actions.announce(`Showing ${feed.title} in Settings`);
        }

        setQuery(query);
    });

    useEffect(() => {
        if (query.feed && subscriptions.state.status !== 'loading' && categories.state.status !== 'loading')
            openOnFeed(query.feed);
    }, [query.feed, subscriptions.state.status, categories.state.status]);

    // A new view lists other rows, so nothing picked in the last one stays picked out of sight, however the view changed
    // (a tab, the sheet, a "2 feeds" link, Back). A ref, not the first render, so a page Next hides and shows keeps it.
    const shownView = useRef(query.view);

    useEffect(() => {
        if (shownView.current === query.view)
            return;

        shownView.current = query.view;
        actions.setArrived(null);
        actions.clearSelection();
    }, [query.view, actions]);

    // Rows come and go with the library, not with a search, filter or view: a table can't lay a deleted row over the
    // others, so the rest slide up into its place.
    const tableRef = useRef<HTMLDivElement>(null);

    useRowMotion(tableRef, [...allCategories.map((category) => categoryKey(category.id)), ...feeds.map((feed) => feedKey(feed.id))], false);

    // A search or filter says how far it narrowed the list ("2 of 5 feeds"); hidden behind the selection bar, it is the
    // one sign the list is filtered.
    const isNarrowed = isSearching || (query.view === 'feeds' && (query.category !== null || query.status !== 'all'));
    const countOf = (shown: number, total: number, one: string, many: string) => (isNarrowed ? `${shown.toLocaleString('en')} of ${plural(total, one, many)}` : plural(shown, one, many));
    const listCount = {
        all: `${countOf(groups.reduce((total, group) => total + group.feeds.length, 0), feeds.length, 'feed', 'feeds')} · ${countOf(groups.filter((group) => group.category).length, allCategories.length, 'category', 'categories')}`,
        categories: countOf(categoryList.length, allCategories.length, 'category', 'categories'),
        feeds: countOf(feedList.length, feeds.length, 'feed', 'feeds'),
    }[query.view];

    useSayCount(`${deferredSearch}|${query.category}|${query.status}`, listCount, actions.announce);

    // A list the server couldn't read is being asked for again.
    if (categories.state.status === 'loading' || subscriptions.state.status === 'loading')
        return <ManagerSkeleton view={query.view} reservesNote={query.into !== null} />;

    // The note shows only for a category that exists; an unknown id is a stale link.
    const intoName = allCategories.find((category) => category.id === query.into)?.name ?? null;
    // A list that failed is empty too, but nothing says there is nothing to manage.
    const isEmptyLibrary = !hasFailed && feeds.length === 0 && allCategories.length === 0;
    const feedFilters = <FeedFilters query={query} onQuery={changeQuery} categories={filterCategories} attentionCount={feeds.filter(needsAttention).length} />;

    return (
        <div data-selecting={isSelecting} data-picking={summary.kind !== 'none'} className="group/manager flex flex-col gap-6 max-md:pb-24">
            <ManagerHeader headingRef={headingRef} library={library} hasFailed={hasFailed} isEmpty={isEmptyLibrary} />
            <div ref={tableRef} className="flex flex-col gap-4">
                {hasFailed ? (
                    <>
                        <ManagerTabs view={query.view} viewHref={viewHref} />
                        <ViewSortButton query={query} viewHref={viewHref} onQuery={changeQuery} categoryNames={categoryNames} filters={null} className="self-start" />
                    </>
                ) : !isEmptyLibrary && (
                    <ManagerTabs view={query.view} viewHref={viewHref} counts={{ categories: allCategories.length, feeds: feeds.length }} />
                )}
                {hasFailed && <LoadFailed lists={failedLists} retry={retry.state} onTryAgain={tryAgain} />}
                <ManagerTools
                    query={query}
                    onQuery={changeQuery}
                    viewHref={viewHref}
                    isSelecting={isSelecting}
                    onSelecting={setSelecting}
                    summary={summary}
                    onClear={clearSelection}
                    onMove={(moving, categoryId) => void moveFeeds(moving, categoryId)}
                    library={library}
                    categoryNames={categoryNames}
                    counts={counts}
                    togglePin={togglePin}
                    filters={query.view === 'feeds' ? feedFilters : null}
                    isEmpty={isEmptyLibrary || hasFailed}
                />
                {intoName !== null && !hasFailed && (
                    <MoveNote
                        name={intoName}
                        onClear={() => {
                            setQuery(query);
                            headingRef.current?.focus();
                        }}
                    />
                )}
                {!isEmptyLibrary && !hasFailed && !(query.view === 'categories' && allCategories.length === 0) && !(query.view === 'feeds' && feeds.length === 0) && (
                    <ListHead
                        count={listCount}
                        isNarrowed={isNarrowed}
                        isSelecting={isSelecting}
                        onSelecting={setSelecting}
                        selectAll={selectAll}
                        hasRows={groups.length + categoryList.length + feedList.length > 0}
                    >
                        {/* Every view's sort lives here; a phone's is in its View and sort sheet. */}
                        <span className="max-sm:hidden">
                            <SortSelect query={query} onQuery={changeQuery} />
                        </span>
                    </ListHead>
                )}
                {body()}
            </div>
            <p role="status" className="sr-only">
                {announcement}
            </p>
            <p id={ROW_KEYS_HINT_ID} hidden>
                {ROW_KEYS_HINT}
            </p>
            {/* Always on the page, so the first selection is announced too, not only the ones after. */}
            <p role="status" className="sr-only">
                {summary.kind === 'none' ? '' : `${selectionLabel(summary)}. Alt+A moves to the actions.`}
            </p>
            <ManagerDialogs headingRef={headingRef} library={library} counts={counts} />
            {/* Room under the list for a phone's selection bar when it is taller than the page's own foot (large text). */}
            <div aria-hidden="true" className="bottom-bar-spacer max-md:-mt-6 md:hidden" />
        </div>
    );
}
