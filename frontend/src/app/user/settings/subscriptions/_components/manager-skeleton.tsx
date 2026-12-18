// Subscriptions while it checks who is signed in: the loaded page's boxes, drawn from its own pieces made invisible (keep
// in step with ManagerHeader, ManagerTabs, ManagerToolbar, ListHead and the lists), so nothing moves when rows arrive.

import type { CSSProperties } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { SEGMENT, SEGMENTS } from '@/components/ui/segments';
import { VIEW_NAMES, type ManagerView } from '../_lib/manager-view';
import { CURRENT_TAB, OTHER_TAB } from './manager-tabs';
import { MOVE_NOTE_HEIGHT } from './move-note';

interface ManagerSkeletonProps {
    // The prerendered fallback can't know it, so it draws All.
    view?: ManagerView;
    // A link opening it to move feeds keeps the note's line.
    reservesNote?: boolean;
}

export function ManagerSkeleton({ view = 'all', reservesNote = false }: ManagerSkeletonProps) {
    const rows = Array.from({ length: 6 }, (_, index) => (
        // The rows' own shape (.lib-row): a tile, the name over its quiet line.
        <li key={index} className="lib-row">
            <span className="lib-lead">
                <span className="lib-tile border-transparent bg-skeleton" />
            </span>
            <span className="lib-text gap-2">
                <span className="h-4 rounded-full bg-skeleton" style={{ width: `${46 - index * 4}%` }} />
                <span className="h-3 w-1/3 rounded-full bg-skeleton" />
            </span>
        </li>
    ));

    return (
        <div aria-busy="true" data-skeleton className="flex max-w-settings flex-col gap-6">
            <p role="status" className="sr-only">
                Loading your subscriptions
            </p>
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-5">
                <div className="flex min-w-0 grow items-start gap-3.5">
                    <span className="mt-1 size-10 flex-none rounded-control bg-skeleton" />
                    <div className="min-w-0 grow">
                        <h1 className="type-headline wrap-break-word hyphens-auto">Subscriptions</h1>
                        <p className="mt-0.5 min-h-lh text-ui" />
                        <p className="min-h-lh text-ui" />
                    </div>
                </div>
                {/* The header's own buttons, invisible on skeleton blocks, so a phone sizes them as it sizes the buttons. */}
                <div aria-hidden="true" className="flex gap-3 self-start max-sm:w-full">
                    <span className="flex rounded-control bg-skeleton">
                        <Button variant="secondary" tabIndex={-1} className="invisible max-sm:w-11 max-sm:flex-none max-sm:justify-center max-sm:px-0">
                            <Icon name="add-feed" size="inline" className="max-sm:hidden" />
                            <Icon name="folder-plus" className="sm:hidden" />
                            <span className="max-sm:sr-only">New category</span>
                        </Button>
                    </span>
                    <span className="flex rounded-control bg-skeleton max-sm:grow">
                        <Button tabIndex={-1} className="invisible max-sm:grow max-sm:whitespace-nowrap">
                            <Icon name="add-feed" />
                            Add feed
                        </Button>
                    </span>
                </div>
            </div>
            <div className="flex flex-col gap-4">
                <div aria-hidden="true" className="flex flex-wrap items-end gap-1.5 border-b-[1.5px] border-ink max-sm:hidden">
                    <span className={view === 'all' ? CURRENT_TAB : OTHER_TAB}>All</span>
                    {/* Room for two digits of each count. */}
                    <span className={`flex items-center gap-2 ${view === 'categories' ? CURRENT_TAB : OTHER_TAB}`}>
                        Categories <span className="invisible text-meta tabular-nums">00</span>
                    </span>
                    <span className={`flex items-center gap-2 ${view === 'feeds' ? CURRENT_TAB : OTHER_TAB}`}>
                        Feeds <span className="invisible text-meta tabular-nums">00</span>
                    </span>
                </div>
                {/* The tools row: the search, then Feeds' filters (its category select at a typical width) or, on a phone, View
                    and sort and Select, so the row wraps where the loaded one does. */}
                <div aria-hidden="true" className="flex flex-wrap items-center gap-x-2 gap-y-2.5 sm:gap-x-3">
                    <span className={`h-11 min-w-0 flex-1 rounded-control bg-skeleton max-sm:min-w-[5.5rem] ${view === 'feeds' ? 'sm:max-w-72 sm:min-w-40' : 'sm:w-[calc(20rem*var(--text-scale))] sm:max-w-full sm:flex-none'}`} />
                    {view === 'feeds' && (
                        <span className="flex flex-wrap items-center gap-x-3 gap-y-2.5 max-sm:hidden">
                            <span className="h-11 w-44 rounded-control bg-skeleton" />
                            <span className={`${SEGMENTS} border-transparent bg-skeleton text-transparent`}>
                                <span className={SEGMENT}>All</span>
                                <span className={SEGMENT}>Pinned</span>
                                <span className={SEGMENT}>Needs attention 0</span>
                            </span>
                        </span>
                    )}
                    <span className="flex h-11 min-w-0 shrink items-center gap-1 rounded-control border-[1.5px] border-transparent bg-skeleton px-2.5 text-ui font-semibold text-transparent sm:hidden">
                        <span className="truncate">{VIEW_NAMES[view]}</span>
                        <Icon name="expand" size="inline" className="flex-none" />
                    </span>
                    <span className="flex h-11 flex-none items-center rounded-control border-[1.5px] border-transparent bg-skeleton px-3 text-ui font-semibold text-transparent sm:hidden">Select</span>
                </div>
                {reservesNote && <div data-note-space className={MOVE_NOTE_HEIGHT} />}
                {/* The list head's line, and its column names' line over the rows. */}
                <div aria-hidden="true">
                    <div className="min-h-11" />
                    <div className="lib">
                        <div className="lib-columns invisible">
                            <span />
                            <span>Unread</span>
                            <span>Layout</span>
                        </div>
                    </div>
                </div>
                {view === 'all' ? (
                    // All's first category: its heading (a skeleton tape on the counts' line), then its stepped feeds.
                    <ul aria-hidden="true" className="lib">
                        <li className="lib-group">
                            <div className="lib-heading">
                                <span className="lib-text">
                                    <span className="lib-tape border-transparent text-transparent" style={{ '--tape': 'var(--color-skeleton)' } as CSSProperties}>
                                        Category
                                    </span>
                                    <span className="lib-quiet invisible">0 feeds</span>
                                </span>
                                {/* Its unread count: a phone's heading gives it a line of its own. */}
                                <span className="lib-unread invisible">0</span>
                                <span className="lib-menu">
                                    <span className="block size-11 lg:size-8 pointer-coarse:size-11" />
                                </span>
                            </div>
                            <ul className="lib-step">{rows}</ul>
                        </li>
                    </ul>
                ) : (
                    <ul aria-hidden="true" className={view === 'feeds' ? 'lib lib-step' : 'lib'}>
                        {rows}
                    </ul>
                )}
            </div>
        </div>
    );
}
