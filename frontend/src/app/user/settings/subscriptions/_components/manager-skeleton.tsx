// Subscriptions while it checks who is signed in: the loaded page's boxes (keep in step with ManagerHeader, ManagerTabs,
// ListHead), so nothing moves when rows arrive. `reservesNote` (a link opening it to move feeds) keeps the note's line.

import type { ManagerView } from '../_lib/manager-view';
import { MOVE_NOTE_HEIGHT } from './move-note';

const TAB = 'rounded-t-control border-[1.5px] border-b-0 px-3.5 text-ui font-semibold';

const CURRENT_TAB = `${TAB} -mb-[1.5px] border-ink bg-workspace pt-2.5 pb-[calc(0.5rem+1.5px)] shadow-[inset_0_4px_0_var(--color-field-lemon)]`;

const OTHER_TAB = `${TAB} border-control-edge bg-ground-2 py-2 text-ink-2`;

interface ManagerSkeletonProps {
    // The prerendered fallback can't know it, so it draws All.
    view?: ManagerView;
    reservesNote?: boolean;
}

export function ManagerSkeleton({ view = 'all', reservesNote = false }: ManagerSkeletonProps) {
    return (
        <div aria-busy="true" aria-label="Loading your subscriptions" data-skeleton className="flex max-w-[54rem] flex-col gap-6">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-5">
                <div className="flex min-w-0 items-start gap-3.5">
                    <span className="mt-1 size-10 flex-none rounded-control bg-skeleton" />
                    <div className="min-w-0">
                        <h1 className="type-headline">Subscriptions</h1>
                        <p className="mt-0.5 min-h-lh text-ui" />
                        <p className="min-h-lh text-ui" />
                    </div>
                </div>
                <div className="flex gap-3 max-sm:w-full max-sm:flex-col">
                    <span className="h-11 w-40 rounded-control bg-skeleton max-sm:order-last max-sm:w-full" />
                    <span className="h-11 w-32 rounded-control bg-skeleton max-sm:w-full" />
                </div>
            </div>
            <div className="flex flex-col gap-4">
                <div aria-hidden="true" className="flex items-end gap-1.5 border-b-[1.5px] border-ink max-sm:hidden">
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
