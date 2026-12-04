'use client';

// Settings › Subscriptions: three views of the same rows. What the reader looks at lives in the URL; what they select
// lives in the store, keyed by row, so a row deleted in another tab drops out and the rest stay selected.

import { UNCATEGORIZED, type CategoryColor } from '@frontpage/shared';
import type { Route } from 'next';
import { useRouter, useSearchParams } from 'next/navigation';
import { useDeferredValue, useRef } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Icon } from '@/components/ui/icon';
import { DeleteCategoriesDialog } from '@/features/categories/components/delete-categories-dialog';
import { CreateCategoryForm } from '@/features/categories/components/new-category';
import { fieldOrNone } from '@/features/categories/fields';
import { leastUsedField, UNCATEGORIZED_NAME } from '@/features/categories/reader-categories';
import { pinAction, pinEntriesOf } from '@/features/pins/pins';
import { UnsubscribeDialog } from '@/features/subscriptions/components/unsubscribe-dialog';
import { SUBSCRIPTIONS_PAGE } from '@/lib/routes';
import {
    categoryRows,
    feedCounts,
    feedRows,
    libraryGroups,
    managerSearch,
    needsAttention,
    parseManagerQuery,
    plural,
    selectAllKeys,
    selectAllLabel,
    selectionLabel,
    shownRowKeys,
    sortBy,
    summarizeSelection,
    type ManagerQuery,
    type ManagerView,
} from '../_lib/manager-view';
import { categoryKey, feedKey, focusLibraryRow } from '../_lib/focus-library-row';
import { useReaderLibrary } from '../../../_lib/use-reader-library';
import { SettingsStoreProvider, useSettings, useSettingsStore } from '../_lib/settings-store';
import { useManagerRename } from '../_lib/use-manager-rename';
import { useManagerRowActions } from '../_lib/use-manager-row-actions';
import { AllItemsView } from './all-items-view';
import { CategoriesTable } from './categories-table';
import { FeedsTable } from './feeds-table';
import type { RowKit } from './library-rows';
import { ManagerSkeleton } from './manager-skeleton';
import { FeedFilters, ManagerToolbar } from './manager-toolbar';
import { SelectionBar } from './selection-bar';
import { ROW_KEYS_HINT, ROW_KEYS_HINT_ID } from '../_lib/use-row-keys';

// The page's UI state lives in a store made here, for as long as the page is mounted (and while Next keeps it hidden),
// as the state it replaces did.
export function SubscriptionsManager() {
    return (
        <SettingsStoreProvider>
            <Manager />
        </SettingsStoreProvider>
    );
}

function Manager() {
    const headingRef = useRef<HTMLHeadingElement>(null);
    // After a change, focus lands on this page's rows; the sidebar hands the library its own.
    const library = useReaderLibrary({
        focus: {
            categories: (ids) => focusLibraryRow(...ids.map((id) => categoryKey(id))),
            feeds: (feeds) => focusLibraryRow(...feeds.map((feed) => feedKey(feed.id))),
            home: () => headingRef.current?.focus(),
        },
    });
    const { categories, subscriptions } = library;
    const router = useRouter();
    const query = parseManagerQuery(useSearchParams());
    const settings = useSettingsStore();
    const { actions } = settings.getState();
    const { search, selected, isSelecting, collapsed, confirming, isCreating, createDraft, announcement } = useSettings(
        useShallow((state) => ({
            search: state.search,
            selected: state.selected,
            isSelecting: state.isSelecting,
            collapsed: state.collapsed,
            confirming: state.confirming,
            isCreating: state.isCreating,
            createDraft: state.createDraft,
            announcement: state.announcement,
        })),
    );
    // Typing stays quick in a long library: the rows follow a moment behind.
    const deferredSearch = useDeferredValue(search);

    const allCategories = categories.state.categories;
    const feeds = subscriptions.state.subscriptions;
    const summary = summarizeSelection(selected, allCategories, feeds);
    const counts = feedCounts(feeds);
    const isSearching = deferredSearch.trim() !== '';
    // Moving a category up or down only means something while the rows show the reader's own order, all of it.
    const isInOrder = query.sort === 'order' && query.direction === 'asc' && !isSearching;
    const { destinations } = library;
    const { renameForm } = useManagerRename(library);
    const { categoryMenu, feedMenu, togglePin } = useManagerRowActions({ library, isInOrder });

    const groups = query.view === 'all' ? libraryGroups(allCategories, feeds, query, deferredSearch) : [];
    const categoryList = query.view === 'categories' ? categoryRows(allCategories, feeds, query, deferredSearch) : [];
    const feedList = query.view === 'feeds' ? feedRows(feeds, allCategories, query, deferredSearch) : [];
    const shownKeys = shownRowKeys(query.view, { groups, categoryList, feedList }, isExpanded);
    const shownSelected = shownKeys.filter((key) => selected.has(key)).length;
    const selectableKeys = selectAllKeys(shownKeys, summary.kind);
    const selectAll = {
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

    function viewHref(view: ManagerView): Route {
        return view === 'all' ? SUBSCRIPTIONS_PAGE : `${SUBSCRIPTIONS_PAGE}?view=${view}`;
    }

    // The bar (and its Clear) goes away, so focus returns to the row last picked, or else the header's box or the search.
    function clearSelection() {
        const key = settings.getState().lastToggled;

        actions.clearSelection();
        requestAnimationFrame(() => {
            const fallback = document.querySelector<HTMLElement>('[data-select-all]') ?? document.querySelector<HTMLElement>('input[type="search"]');

            if (key && document.querySelector(`[data-row-key="${CSS.escape(key)}"]`)) {
                focusLibraryRow(key);
            } else {
                fallback?.focus();
            }
        });
    }

    function isExpanded(groupKey: string): boolean {
        return isSearching || !collapsed.has(groupKey);
    }

    // The rows go at once, so focus moves to the page's heading rather than being lost with them. They leave the
    // selection only once the server agrees: a refusal (or a row deleted in another tab) brings them back selected.
    function confirm() {
        if (!confirming)
            return;

        const gone = new Set(confirming.kind === 'delete' ? confirming.categories.map((category) => categoryKey(category.id)) : confirming.feeds.map((feed) => feedKey(feed.id)));
        const done = confirming.kind === 'delete' ? categories.remove(confirming.categories) : subscriptions.unsubscribe(confirming.feeds);

        void done.then((isDone) => {
            if (isDone)
                actions.dropGone(gone);
        });

        actions.confirm(null);
        requestAnimationFrame(() => headingRef.current?.focus());
    }

    async function create(name: string, color: CategoryColor | null) {
        const result = await categories.create(name, color);

        if ('href' in result) {
            actions.endCreate();
            actions.announce(`Created ${name}.`);
        }

        return result;
    }

    const selectionPins = pinEntriesOf(summary.categories, summary.feeds);
    const kit: RowKit = { renameForm, categoryMenu, feedMenu, fieldColor, categoryName };

    const noResults = (
        <EmptyState
            icon="no-results"
            title={`Nothing matches “${deferredSearch.trim()}”`}
            action={
                <Button variant="secondary" onClick={() => actions.setSearch('')}>
                    Clear search
                </Button>
            }
        >
            Try another name, or clear the search to see everything.
        </EmptyState>
    );

    function body() {
        if (isEmptyLibrary) {
            // When the lists didn't load, the alert above says so; "nothing yet" would be untrue.
            if (hasLoadFailed)
                return null;

            return (
                <EmptyState icon="empty-folder" title="Nothing to manage yet">
                    The feeds you follow and the categories you make line up here.
                </EmptyState>
            );
        }

        switch (query.view) {
            case 'all':
                return groups.length === 0 ? (
                    noResults
                ) : (
                    <AllItemsView
                        groups={groups}
                        kit={kit}
                        isExpanded={isExpanded}
                        onToggleExpanded={actions.toggleCollapsed}
                        onDeleteEmpty={(category) => actions.confirm({ kind: 'delete', categories: [category] })}
                        uncategorizedName={UNCATEGORIZED_NAME}
                    />
                );
            case 'categories':
                if (allCategories.length === 0) {
                    return (
                        <EmptyState icon="folder-plus" title="No categories yet">
                            Group feeds into categories to read them together. New category is at the top of the page.
                        </EmptyState>
                    );
                }

                return categoryList.length === 0 ? (
                    noResults
                ) : (
                    <CategoriesTable
                        rows={categoryList}
                        query={query}
                        onSort={(sort) => setQuery(sortBy(query, sort))}
                        kit={kit}
                        feedsHref={(categoryId) => `${SUBSCRIPTIONS_PAGE}?view=feeds&category=${categoryId}`}
                        selectAll={selectAll}
                    />
                );
            case 'feeds':
                if (feedList.length === 0)
                    return isSearching ? noResults : <EmptyFeeds query={query} hasFeeds={feeds.length > 0} onShowAll={() => setQuery({ ...query, category: null, status: 'all' })} />;

                return (
                    <FeedsTable
                        rows={feedList}
                        query={query}
                        onSort={(sort) => setQuery(sortBy(query, sort))}
                        kit={kit}
                        destinations={destinations}
                        onMove={(feed, categoryId) => void subscriptions.move([feed], categoryId)}
                        selectAll={selectAll}
                    />
                );
        }
    }

    // A list the server couldn't read is being asked for again.
    if (categories.state.status === 'loading' || subscriptions.state.status === 'loading')
        return <ManagerSkeleton />;

    const hasLoadFailed = categories.state.status === 'error' || subscriptions.state.status === 'error';
    const isEmptyLibrary = feeds.length === 0 && allCategories.length === 0;
    const filterCategories = destinations.map((destination) => ({ value: destination.id ?? UNCATEGORIZED, name: destination.name }));
    const deletingCategories = confirming?.kind === 'delete' ? confirming.categories : [];

    return (
        <div data-selecting={isSelecting} className="group/manager flex flex-col gap-6 max-md:pb-24">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <h1 ref={headingRef} tabIndex={-1} className="type-headline">
                        Subscriptions
                    </h1>
                    <p className="font-display text-title font-semibold text-muted">
                        {plural(feeds.length, 'feed', 'feeds')} · {plural(allCategories.length, 'category', 'categories')}
                    </p>
                </div>
                <Button aria-expanded={isCreating} onClick={() => actions.setCreating(!isCreating)}>
                    <Icon name="add-feed" size="inline" />
                    New category
                </Button>
            </header>
            {isCreating && (
                <div className="max-w-md">
                    <CreateCategoryForm
                        suggestedField={leastUsedField(allCategories.map((category) => category.color))}
                        draft={createDraft}
                        onDraftChange={actions.setCreateDraft}
                        onCreate={create}
                        onCancel={() => {
                            actions.endCreate();
                        }}
                    />
                </div>
            )}
            {hasLoadFailed && (
                <div role="alert" className="flex flex-wrap items-center gap-3 rounded-control border-[1.5px] border-error px-4 py-3">
                    <Icon name="error" className="text-error" />
                    <p className="min-w-0 flex-1 font-semibold">Some of your feeds and categories didn&rsquo;t load.</p>
                    <Button
                        variant="secondary"
                        onClick={() => {
                            void categories.reload();
                            void subscriptions.reload();
                        }}
                    >
                        <Icon name="refresh" size="inline" />
                        Try again
                    </Button>
                </div>
            )}
            <div className="flex flex-col gap-4">
                {/* While anything is selected, the ink toolbar takes the search row's place, at its height (on a phone, the */}
                {/* screen's foot). An empty library has nothing to search or sort. */}
                <div className={isEmptyLibrary ? 'hidden' : summary.kind === 'none' ? '' : 'md:hidden'}>
                    <ManagerToolbar
                        query={query}
                        search={search}
                        onSearch={actions.setSearch}
                        viewHref={viewHref}
                        onQuery={setQuery}
                        isSelecting={isSelecting}
                        onSelecting={(next) => {
                            actions.setSelecting(next);

                            if (!next)
                                clearSelection();
                        }}
                    />
                </div>
                {summary.kind !== 'none' && (
                    <SelectionBar
                        summary={summary}
                        selectAllLabel={selectableKeys.every((key) => selected.has(key)) ? null : selectAllLabel(summary.kind, selectableKeys.length)}
                        onSelectAll={() => actions.selectAll(selectableKeys)}
                        onClear={clearSelection}
                        destinations={destinations}
                        onMove={(categoryId) => void subscriptions.move(summary.feeds, categoryId)}
                        onUnsubscribe={() => actions.confirm({ kind: 'unsubscribe', feeds: summary.feeds })}
                        onDelete={() => actions.confirm({ kind: 'delete', categories: summary.categories })}
                        pinLabel={pinAction(selectionPins) === 'pin' ? 'Pin' : 'Unpin'}
                        onPin={() => togglePin(selectionPins)}
                        feedsByCategory={counts}
                    />
                )}
                {query.view === 'feeds' && !isEmptyLibrary && (
                    <FeedFilters query={query} onQuery={setQuery} categories={filterCategories} attentionCount={feeds.filter(needsAttention).length} />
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
            <DeleteCategoriesDialog
                names={deletingCategories.map((category) => category.name)}
                feedCount={deletingCategories.reduce((total, category) => total + (counts.get(category.id) ?? 0), 0)}
                onConfirm={confirm}
                onCancel={() => actions.confirm(null)}
            />
            <UnsubscribeDialog titles={confirming?.kind === 'unsubscribe' ? confirming.feeds.map((feed) => feed.title) : []} onConfirm={confirm} onCancel={() => actions.confirm(null)} />
        </div>
    );
}

// The Feeds view with nothing to show under its filters: why, and the way back to every feed.
function EmptyFeeds({ query, hasFeeds, onShowAll }: { query: ManagerQuery; hasFeeds: boolean; onShowAll: () => void }) {
    if (!hasFeeds) {
        return (
            <EmptyState icon="feed" title="You don't follow any feeds yet">
                Feeds you subscribe to line up here, with their category and how they&rsquo;re doing.
            </EmptyState>
        );
    }

    const isAttention = query.status === 'attention';
    const action = (
        <Button variant="secondary" onClick={onShowAll}>
            Show every feed
        </Button>
    );

    if (isAttention && !query.category) {
        return (
            <EmptyState icon="healthy" title="Every feed is healthy" action={action}>
                None of your feeds are failing right now.
            </EmptyState>
        );
    }

    return (
        <EmptyState icon="empty-folder" title={query.status === 'pinned' ? 'No pinned feeds here' : 'No feeds here'} action={action}>
            {query.status === 'pinned' ? 'Pin a feed from its ⋯ menu to keep it at the top of the sidebar.' : 'Move a feed here from its ⋯ menu, or pick another category.'}
        </EmptyState>
    );
}
