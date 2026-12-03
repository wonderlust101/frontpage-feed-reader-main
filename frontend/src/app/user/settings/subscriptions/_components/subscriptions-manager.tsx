'use client';

// Settings › Subscriptions: one place to manage every category and feed, in three views of the same rows (All items,
// Categories, Feeds). What the reader looks at lives in the URL; what they select lives here, keyed by row, so a feed
// deleted in another tab drops out and the rest stay selected. Destructive actions ask first, then offer Undo, as in the
// sidebar, and every change shows in the sidebar at once: both read the shell's one library.

import { MAX_CATEGORY_NAME_LENGTH, MAX_CUSTOM_TITLE_LENGTH, UNCATEGORIZED, type CategoryColor, type PinTarget, type Subscription } from '@frontpage/shared';
import { useRouter, useSearchParams } from 'next/navigation';
import { useDeferredValue, useEffect, useRef, useState, type MouseEvent } from 'react';
import { useFeedbackActions } from '@/components/app-shell/feedback-store';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Icon } from '@/components/ui/icon';
import { CategoryRowMenu } from '@/features/categories/components/category-row-menu';
import { DeleteCategoriesDialog } from '@/features/categories/components/delete-categories-dialog';
import { CreateCategoryForm, type CreateDraft } from '@/features/categories/components/new-category';
import { fieldOrNone } from '@/features/categories/fields';
import { leastUsedField, UNCATEGORIZED_NAME, type CategoryMove } from '@/features/categories/reader-categories';
import { pinAction, type PinEntry } from '@/features/pins/pins';
import { FeedRowMenu } from '@/features/subscriptions/components/feed-row-menu';
import { UnsubscribeDialog } from '@/features/subscriptions/components/unsubscribe-dialog';
import {
    categoryKey,
    categoryRows,
    feedCounts,
    feedKey,
    feedRows,
    libraryGroups,
    managerSearch,
    needsAttention,
    parseManagerQuery,
    plural,
    selectionLabel,
    sortBy,
    summarizeSelection,
    type LibraryCategory,
    type ManagerQuery,
    type ManagerView,
    type SelectionKind,
} from '@/features/subscriptions/library-view';
import { focusLibraryRow } from '@/features/subscriptions/focus-library-row';
import { useReaderLibrary } from '../../../_components/reader-library';
import { isBusyElsewhere } from '../../../_lib/reveal-row';
import { SUBSCRIPTIONS_PAGE } from '../../../_data/settings-pages';
import { AllItemsView } from './all-items-view';
import { CategoriesTable } from './categories-table';
import { FeedsTable } from './feeds-table';
import { InlineRename, type RowKit } from './library-rows';
import { ManagerSkeleton } from './manager-skeleton';
import { FeedFilters, ManagerToolbar } from './manager-toolbar';
import { SelectionBar } from './selection-bar';
import { ROW_KEYS_HINT, ROW_KEYS_HINT_ID } from './use-row-keys';

type Confirming = { kind: 'unsubscribe'; feeds: Subscription[] } | { kind: 'delete'; categories: LibraryCategory[] } | null;

const EMPTY_DRAFT: CreateDraft = { name: '', pickedField: null };

export function SubscriptionsManager() {
    const library = useReaderLibrary();
    const feedback = useFeedbackActions();
    const { categories, subscriptions, pins } = library;
    const router = useRouter();
    const query = parseManagerQuery(useSearchParams());
    const [search, setSearch] = useState('');
    // Typing stays quick in a long library: the rows follow a moment behind.
    const deferredSearch = useDeferredValue(search);
    const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set());
    const [isSelecting, setIsSelecting] = useState(false);
    const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set());
    const [renaming, setRenaming] = useState<string | null>(null);
    // A rename the server refused, reopened with what was typed and why.
    const [refused, setRefused] = useState<{ key: string; draft: string; error: string } | null>(null);
    const [confirming, setConfirming] = useState<Confirming>(null);
    const [isCreating, setIsCreating] = useState(false);
    const [createDraft, setCreateDraft] = useState(EMPTY_DRAFT);
    const [announcement, setAnnouncement] = useState('');
    const headingRef = useRef<HTMLHeadingElement>(null);
    // The row last ticked or unticked, where focus goes back when the selection is cleared.
    const lastToggled = useRef<string | null>(null);
    // Whether a form or dialog is open, for a rename refused later; read when the answer comes, not when it was asked.
    const busyRef = useRef(false);

    useEffect(() => {
        busyRef.current = isCreating || renaming !== null || confirming !== null;
    });

    const allCategories = categories.state.categories;
    const feeds = subscriptions.state.subscriptions;
    const summary = summarizeSelection(selected, allCategories, feeds);
    const counts = feedCounts(feeds);
    const isSearching = deferredSearch.trim() !== '';
    // Moving a category up or down only means something while the rows show the reader's own order, all of it.
    const isInOrder = query.sort === 'order' && query.direction === 'asc' && !isSearching;
    const { destinations } = library;

    const groups = query.view === 'all' ? libraryGroups(allCategories, feeds, query, deferredSearch) : [];
    const categoryList = query.view === 'categories' ? categoryRows(allCategories, feeds, query, deferredSearch) : [];
    const feedList = query.view === 'feeds' ? feedRows(feeds, allCategories, query, deferredSearch) : [];
    const shownKeys = {
        all: groups.flatMap((group) => [
            ...(group.category ? [categoryKey(group.category.id)] : []),
            ...(isExpanded(group.category ? categoryKey(group.category.id) : 'uncategorized') ? group.feeds.map((feed) => feedKey(feed.id)) : []),
        ]),
        categories: categoryList.map((row) => categoryKey(row.category.id)),
        feeds: feedList.map((feed) => feedKey(feed.id)),
    }[query.view];
    const shownSelected = shownKeys.filter((key) => selected.has(key)).length;
    const selectAllKeys = shownKeys.filter((key) => summary.kind === 'mixed' || summary.kind === 'none' || key.startsWith(summary.kind === 'feeds' ? 'feed:' : 'category:'));
    const selectAll = {
        checked: shownKeys.length > 0 && shownSelected === shownKeys.length,
        mixed: shownSelected > 0 && shownSelected < shownKeys.length,
        onToggle: toggleShown,
    };

    function fieldColor(categoryId: string | null): string {
        const category = categoryId === null ? undefined : allCategories.find((entry) => entry.id === categoryId);

        return fieldOrNone(category?.color ?? undefined).color;
    }

    function categoryName(categoryId: string | null): string {
        return allCategories.find((entry) => entry.id === categoryId)?.name ?? UNCATEGORIZED_NAME;
    }

    function setQuery(next: ManagerQuery) {
        router.replace(`${SUBSCRIPTIONS_PAGE}${managerSearch(next)}`, { scroll: false });
    }

    function viewHref(view: ManagerView): string {
        return view === 'all' ? SUBSCRIPTIONS_PAGE : `${SUBSCRIPTIONS_PAGE}?view=${view}`;
    }

    function toggle(key: string) {
        lastToggled.current = key;
        setSelected((current) => {
            const next = new Set(current);

            if (!next.delete(key))
                next.add(key);

            return next;
        });
    }

    // Select every row shown, or, once they all are, none of them; rows outside the view keep their state.
    function toggleShown() {
        setSelected((current) => {
            const next = new Set(current);
            const isAllShown = shownKeys.every((key) => current.has(key));

            for (const key of shownKeys) {
                if (isAllShown) {
                    next.delete(key);
                } else {
                    next.add(key);
                }
            }

            return next;
        });
    }

    // The bar (and its Clear) goes away, so focus returns to the row last picked, or else the header's box or the search.
    function clearSelection() {
        const key = lastToggled.current;

        setSelected(new Set());
        requestAnimationFrame(() => {
            const fallback = document.querySelector<HTMLElement>('[data-select-all]') ?? document.querySelector<HTMLElement>('input[type="search"]');

            if (key && document.querySelector(`[data-row-key="${CSS.escape(key)}"]`)) {
                focusLibraryRow(key);
            } else {
                fallback?.focus();
            }
        });
    }

    // The bar's Select all takes the rows shown of the kind already picked, so feeds stay feeds and the bulk actions stay
    // on offer; a mix takes everything shown.
    function selectAllOfKind() {
        setSelected((current) => new Set([...current, ...selectAllKeys]));
    }

    function isExpanded(groupKey: string): boolean {
        return isSearching || !collapsed.has(groupKey);
    }

    function toggleExpanded(groupKey: string) {
        setCollapsed((current) => {
            const next = new Set(current);

            if (!next.delete(groupKey))
                next.add(groupKey);

            return next;
        });
    }

    // One button for any selection: Pin while some aren't pinned, Unpin once they all are.
    function togglePin(entries: PinEntry[]) {
        const targets: PinTarget[] = entries.map(({ type, id }) => ({ type, id }));

        if (pinAction(entries) === 'unpin') {
            void pins.unpin(targets);
        } else {
            void pins.pin(targets);
        }
    }

    function renameForm(key: string) {
        if (renaming !== key)
            return null;

        const category = allCategories.find((entry) => categoryKey(entry.id) === key);
        const feed = feeds.find((entry) => feedKey(entry.id) === key);

        const retry = refused?.key === key ? { draft: refused.draft, initialError: refused.error } : {};

        // A name the server would refuse stays in the field; any other closes it and shows at once.
        if (category) {
            return (
                <InlineRename
                    label={`Rename ${category.name}`}
                    initial={category.name}
                    {...retry}
                    maxLength={MAX_CATEGORY_NAME_LENGTH}
                    onSave={async (name) => {
                        const problem = categories.checkName(name, category.id);

                        if (problem)
                            return problem.message;

                        setAnnouncement(`Renamed to ${name.trim()}.`);
                        void categories.rename(category, name.trim()).then((refusal) => refusal && refuseRename(key, name, refusal.message, category.name));

                        return undefined;
                    }}
                    onDone={() => endRename(key)}
                />
            );
        }

        if (feed) {
            return (
                <InlineRename
                    label={`Rename ${feed.title}`}
                    initial={feed.title}
                    {...retry}
                    placeholder={feed.feedTitle}
                    maxLength={MAX_CUSTOM_TITLE_LENGTH}
                    onSave={async (title) => {
                        const problem = subscriptions.checkTitle(feed, title);

                        if (problem)
                            return problem;

                        setAnnouncement(`Renamed to ${title.trim() || feed.feedTitle}.`);
                        void subscriptions.rename(feed, title).then((refusal) => refusal && refuseRename(key, title, refusal, feed.title));

                        return undefined;
                    }}
                    onDone={() => endRename(key)}
                />
            );
        }

        return null;
    }

    // The form goes, so focus returns to its row.
    function endRename(key: string) {
        setRenaming(null);
        setRefused(null);
        focusLibraryRow(key);
    }

    // A refused rename reopens its field with what was typed and why. When the reader is busy with another form or dialog
    // by then, that would take it from them: a toast says so instead, and its Try again reopens the field.
    function refuseRename(key: string, typed: string, error: string, oldName: string) {
        if (busyRef.current || isBusyElsewhere()) {
            feedback.show({
                tone: 'error',
                lead: 'Not renamed.',
                message: `${oldName} keeps its name. ${error}`,
                onRetry: () => {
                    feedback.close();
                    reopenRename(key, typed, error);
                },
            });

            return;
        }

        reopenRename(key, typed, error);
    }

    // A feed in a folded group unfolds it first, so the field is on screen.
    function reopenRename(key: string, draft: string, error: string) {
        const feed = feeds.find((entry) => feedKey(entry.id) === key);
        const groupKey = feed?.categoryId ? categoryKey(feed.categoryId) : 'uncategorized';

        if (feed)
            setCollapsed((current) => new Set([...current].filter((entry) => entry !== groupKey)));

        setRefused({ key, draft, error });
        setRenaming(key);
    }

    // On a phone in Select mode, a tap on a row toggles it, unless it landed on one of the row's own controls.
    function rowTap(key: string) {
        if (!isSelecting)
            return undefined;

        return (event: MouseEvent<HTMLElement>) => {
            if (!(event.target instanceof Element) || !event.target.closest('a, button, select, input, label, textarea'))
                toggle(key);
        };
    }

    function categoryMenu(category: LibraryCategory) {
        const index = allCategories.findIndex((entry) => entry.id === category.id);
        const reorder = { onMove: (move: CategoryMove) => categories.move(category, move), first: index === 0, last: index === allCategories.length - 1 };

        return (
            <CategoryRowMenu
                announce={setAnnouncement}
                place="table"
                category={{ name: category.name, fieldId: category.color ?? 'none', isPinned: category.pinPosition !== null }}
                onRecolor={(fieldId) => void categories.recolor(category, fieldId === 'none' ? null : fieldId)}
                reorder={isInOrder ? reorder : undefined}
                onTogglePin={() => togglePin([categoryPin(category)])}
                onRename={() => setRenaming(categoryKey(category.id))}
                onMarkAllRead={() => void library.markAllRead({ category: category.id }, category.name)}
                onDelete={() => setConfirming({ kind: 'delete', categories: [category] })}
            />
        );
    }

    function feedMenu(feed: Subscription) {
        return (
            <FeedRowMenu
                feed={{ title: feed.title, siteUrl: feed.siteUrl, categoryId: feed.categoryId, isPinned: feed.pinPosition !== null }}
                destinations={destinations}
                onTogglePin={() => togglePin([feedPin(feed)])}
                onRename={() => setRenaming(feedKey(feed.id))}
                onMove={(categoryId) => void subscriptions.move([feed], categoryId)}
                onMarkAllRead={() => void library.markAllRead({ feed: feed.feedId }, feed.title)}
                onUnsubscribe={() => setConfirming({ kind: 'unsubscribe', feeds: [feed] })}
            />
        );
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
                setSelected((current) => new Set([...current].filter((key) => !gone.has(key))));
        });

        setConfirming(null);
        requestAnimationFrame(() => headingRef.current?.focus());
    }

    async function create(name: string, color: CategoryColor | null) {
        const result = await categories.create(name, color);

        if ('href' in result) {
            setIsCreating(false);
            setCreateDraft(EMPTY_DRAFT);
            setAnnouncement(`Created ${name}.`);
        }

        return result;
    }

    const selectionPins = [...summary.categories.map(categoryPin), ...summary.feeds.map(feedPin)];
    const kit: RowKit = { isSelected: (key) => selected.has(key), toggle, renameForm, categoryMenu, feedMenu, fieldColor, categoryName, rowTap };

    const noResults = (
        <EmptyState
            icon="no-results"
            title={`Nothing matches “${deferredSearch.trim()}”`}
            action={
                <Button variant="secondary" onClick={() => setSearch('')}>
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
                        onToggleExpanded={toggleExpanded}
                        onDeleteEmpty={(category) => setConfirming({ kind: 'delete', categories: [category] })}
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
                <Button aria-expanded={isCreating} onClick={() => setIsCreating(!isCreating)}>
                    <Icon name="add-feed" size="inline" />
                    New category
                </Button>
            </header>
            {isCreating && (
                <div className="max-w-md">
                    <CreateCategoryForm
                        suggestedField={leastUsedField(allCategories.map((category) => category.color))}
                        draft={createDraft}
                        onDraftChange={setCreateDraft}
                        onCreate={create}
                        onCancel={() => {
                            setIsCreating(false);
                            setCreateDraft(EMPTY_DRAFT);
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
                        onSearch={setSearch}
                        viewHref={viewHref}
                        onQuery={setQuery}
                        isSelecting={isSelecting}
                        onSelecting={(next) => {
                            setIsSelecting(next);

                            if (!next)
                                clearSelection();
                        }}
                    />
                </div>
                {summary.kind !== 'none' && (
                    <SelectionBar
                        summary={summary}
                        selectAllLabel={selectAllKeys.every((key) => selected.has(key)) ? null : selectAllLabel(summary.kind, selectAllKeys.length)}
                        onSelectAll={selectAllOfKind}
                        onClear={clearSelection}
                        destinations={destinations}
                        onMove={(categoryId) => void subscriptions.move(summary.feeds, categoryId)}
                        onUnsubscribe={() => setConfirming({ kind: 'unsubscribe', feeds: summary.feeds })}
                        onDelete={() => setConfirming({ kind: 'delete', categories: summary.categories })}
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
                onCancel={() => setConfirming(null)}
            />
            <UnsubscribeDialog titles={confirming?.kind === 'unsubscribe' ? confirming.feeds.map((feed) => feed.title) : []} onConfirm={confirm} onCancel={() => setConfirming(null)} />
        </div>
    );
}

// "Select all 12 feeds", "Select all 6 categories", or "Select all 18" for a mix.
function selectAllLabel(kind: SelectionKind, count: number): string {
    if (kind === 'feeds')
        return `Select all ${plural(count, 'feed', 'feeds')}`;

    if (kind === 'categories')
        return `Select all ${plural(count, 'category', 'categories')}`;

    return `Select all ${count.toLocaleString('en')}`;
}

function categoryPin(category: LibraryCategory): PinEntry {
    return { type: 'category', id: category.id, pinPosition: category.pinPosition };
}

function feedPin(feed: Subscription): PinEntry {
    return { type: 'feed', id: feed.id, pinPosition: feed.pinPosition };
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
