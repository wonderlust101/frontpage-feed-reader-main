'use client';

// The tools row and, while anything is selected, the selection bar laid over it in one grid cell (the rows stay put),
// stuck under the app's header on wider screens so it stays in reach down a long list; a phone's sits at its foot.

import type { PageLayout } from '@frontpage/shared';
import type { Route } from 'next';
import type { ReactNode } from 'react';
import type { ItemScope } from '@/features/items/items-query';
import { pinAction, pinEntriesOf } from '@/features/pins/pins';
import type { ReaderLibrary } from '../../../_hooks/use-reader-library';
import { layoutName } from '../../../_lib/resolve-layout';
import { plural } from '../../_lib/plural';
import { feedCounts, filterNames, selectAllLabel, type ManagerQuery, type ManagerView, type SelectionSummary } from '../_lib/manager-view';
import { useSettings, useSettingsStore } from '../_lib/settings-store';
import { ManagerToolbar } from './manager-toolbar';
import { SelectionBar } from './selection-bar';

interface ManagerToolsProps {
    query: ManagerQuery;
    onQuery: (query: ManagerQuery) => void;
    viewHref: (view: ManagerView) => Route;
    isSelecting: boolean;
    onSelecting: (isSelecting: boolean) => void;
    summary: SelectionSummary;
    // The rows Select all would add, and whether they all are already.
    selectable: { keys: string[]; areAllPicked: boolean };
    onClear: () => void;
    onMove: (feeds: SelectionSummary['feeds'], categoryId: string | null) => void;
    library: ReaderLibrary;
    // Feeds' category filter's names, by value.
    categoryNames: Map<string, string>;
    counts: ReturnType<typeof feedCounts>;
    togglePin: (entries: ReturnType<typeof pinEntriesOf>) => void;
    // Feeds' filters, for the tools row and the phone sheet; the other views have none.
    filters: ReactNode;
    isEmpty: boolean;
}

// Stuck under the header with the page's own colour in the gap above, so rows scrolling by don't show through it; the
// cell lets taps through to the rows beside the bar.
const STUCK = 'pointer-events-none md:sticky md:top-[calc(var(--shell-header-h)+0.5rem)] md:z-10 md:before:absolute md:before:inset-x-0 md:before:-top-2 md:before:h-2 md:before:bg-workspace';

export function ManagerTools(props: ManagerToolsProps) {
    const { query, onQuery, viewHref, isSelecting, onSelecting, summary, selectable, onClear, onMove } = props;
    const { library, categoryNames, counts, togglePin, filters, isEmpty } = props;
    const { actions } = useSettingsStore().getState();
    const search = useSettings((state) => state.search);
    const isPicking = summary.kind !== 'none';
    const pins = pinEntriesOf(summary.categories, summary.feeds);
    const names = filterNames(query, search, categoryNames);
    const filtered = names.length === 0 ? null : { text: names.join(', '), label: names.length === 1 && search.trim() ? `Clear the search ${names[0]}` : `Clear the search and filters: ${names.join(', ')}` };

    // Every picked feed's (or category's) page at once, said in one line.
    function setLayouts(layout: PageLayout | null) {
        const scopes: ItemScope[] = summary.kind === 'feeds' ? summary.feeds.map((feed) => ({ kind: 'feed', id: feed.feedId })) : summary.categories.map((category) => ({ kind: 'category', id: category.id }));
        const rows = summary.kind === 'feeds' ? plural(summary.feeds.length, 'feed', 'feeds') : plural(summary.categories.length, 'category', 'categories');
        const follow = summary.kind === 'feeds' ? 'their category' : 'All items';

        void library.setPageLayouts(scopes, layout, layout ? `${rows} now show ${layoutName(layout)}.` : `${rows} now follow ${follow}.`);
    }

    return (
        <div className={`grid grid-cols-[minmax(0,1fr)] ${isEmpty ? 'hidden' : ''} ${isPicking ? STUCK : ''}`}>
            <div className={`[grid-area:1/1] ${isPicking ? 'md:invisible' : ''} pointer-events-auto`}>
                <ManagerToolbar
                    query={query}
                    categoryNames={categoryNames}
                    search={search}
                    onSearch={actions.setSearch}
                    viewHref={viewHref}
                    onQuery={onQuery}
                    isSelecting={isSelecting}
                    onSelecting={onSelecting}
                    filters={filters}
                >
                    {filters}
                </ManagerToolbar>
            </div>
            {isPicking && (
                <div className="pointer-events-auto self-start md:[grid-area:1/1]">
                    <SelectionBar
                        summary={summary}
                        selectAllLabel={selectable.areAllPicked ? null : selectAllLabel(summary.kind, selectable.keys.length)}
                        onSelectAll={() => actions.selectAll(selectable.keys)}
                        onClear={onClear}
                        destinations={library.destinations}
                        onMove={(categoryId) => onMove(summary.feeds, categoryId)}
                        onMoveToNew={() => actions.createFor(summary.feeds)}
                        onLayout={setLayouts}
                        filtered={filtered}
                        onClearFiltered={() => {
                            actions.setSearch('');

                            if (query.category !== null || query.status !== 'all')
                                onQuery({ ...query, category: null, status: 'all' });
                        }}
                        onUnsubscribe={() => actions.confirm({ kind: 'unsubscribe', feeds: summary.feeds })}
                        onDelete={() => actions.confirm({ kind: 'delete', categories: summary.categories })}
                        pinLabel={pinAction(pins) === 'pin' ? 'Pin' : 'Unpin'}
                        onPin={() => togglePin(pins)}
                        feedsByCategory={counts}
                    />
                </div>
            )}
        </div>
    );
}
