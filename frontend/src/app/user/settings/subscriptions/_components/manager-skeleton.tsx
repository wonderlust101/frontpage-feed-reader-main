// Subscriptions while it checks who is signed in: the loaded page's boxes (keep in step with ManagerHeader, ManagerTabs,
// ListHead), so nothing moves when rows arrive. `reservesNote` (a link opening it to move feeds) keeps the note's line.

import type { ManagerView } from '../_lib/manager-view';
import { CURRENT_TAB, OTHER_TAB } from './manager-tabs';
import { MOVE_NOTE_HEIGHT } from './move-note';

interface ManagerSkeletonProps {
    // The prerendered fallback can't know it, so it draws All.
    view?: ManagerView;
    reservesNote?: boolean;
}

export function ManagerSkeleton({ view = 'all', reservesNote = false }: ManagerSkeletonProps) {
    return (
        <div aria-busy="true" data-skeleton className="flex max-w-[54rem] flex-col gap-6">
            <p role="status" className="sr-only">
                Loading your subscriptions
            </p>
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-5">
                <div className="flex min-w-0 items-start gap-3.5">
                    <span className="mt-1 size-10 flex-none rounded-control bg-skeleton" />
                    <div className="min-w-0">
                        <h1 className="type-headline">Subscriptions</h1>
                        <p className="mt-0.5 min-h-lh text-ui" />
                        <p className="min-h-lh text-ui" />
                    </div>
                </div>
                <div className="flex gap-3 self-start max-sm:w-full max-sm:flex-wrap-reverse">
                    {/* New category's and Add feed's own widths, so a phone wraps them where it wraps the buttons. */}
                    <span className="h-11 w-45 rounded-control bg-skeleton max-sm:grow" />
                    <span className="h-11 w-36 rounded-control bg-skeleton max-sm:grow" />
                </div>
            </div>
            <div className="flex flex-col gap-4">
                <div aria-hidden="true" className="flex flex-wrap items-end gap-1.5 border-b-[1.5px] border-ink max-sm:hidden">
                    <span className={view === 'all' ? CURRENT_TAB : OTHER_TAB}>All</span>
                    <span className={view === 'categories' ? CURRENT_TAB : OTHER_TAB}>Categories</span>
                    <span className={view === 'feeds' ? CURRENT_TAB : OTHER_TAB}>Feeds</span>
                </div>
                <div className="h-11 w-full rounded-control bg-skeleton sm:w-[calc(20rem*var(--text-scale))]" />
                {reservesNote && <div data-note-space className={MOVE_NOTE_HEIGHT} />}
                <div className="min-h-11" />
                {/* The rows' own shape (.lib-row): a tile, the name over its quiet line. */}
                <div aria-hidden="true" className="lib">
                    {Array.from({ length: 6 }, (_, index) => (
                        <div key={index} className="lib-row">
                            <span className="lib-lead">
                                <span className="size-10 rounded-control bg-skeleton" />
                            </span>
                            <span className="lib-text gap-2">
                                <span className="h-4 rounded-full bg-skeleton" style={{ width: `${46 - index * 4}%` }} />
                                <span className="h-3 w-1/3 rounded-full bg-skeleton" />
                            </span>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
