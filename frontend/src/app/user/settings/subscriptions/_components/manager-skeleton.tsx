// What Subscriptions shows while it checks who is signed in: the loaded page's own boxes (the header with its two
// reserved lines and buttons, the tab strip, the tools row and the list head), so nothing moves when the rows arrive.
// With `reservesNote` (a link that opens it ready to move feeds) it keeps the note's line too. Keep it in step with
// ManagerHeader, ManagerTabs and ListHead.

import { MOVE_NOTE_HEIGHT } from './move-note';

const TAB = 'rounded-t-control border-[1.5px] border-b-0 px-3.5 text-ui font-semibold';

export function ManagerSkeleton({ reservesNote = false }: { reservesNote?: boolean }) {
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
                    <span className={`${TAB} -mb-[1.5px] border-ink bg-workspace pt-2.5 pb-[calc(0.5rem+1.5px)] shadow-[inset_0_4px_0_var(--color-field-lemon)]`}>All</span>
                    <span className={`${TAB} border-control-edge bg-ground-2 py-2 text-ink-2`}>Categories</span>
                    <span className={`${TAB} border-control-edge bg-ground-2 py-2 text-ink-2`}>Feeds</span>
                </div>
                <div className="h-11 w-full rounded-control bg-skeleton sm:w-80" />
                {reservesNote && <div data-note-space className={MOVE_NOTE_HEIGHT} />}
                <div className="min-h-11" />
                <div className="rule-t flex flex-col">
                    {Array.from({ length: 6 }, (_, index) => (
                        <div key={index} className="flex h-12 items-center gap-3 border-b border-rule-soft px-2">
                            <span className="size-5 rounded-tag bg-skeleton" />
                            <span className="h-4 rounded-full bg-skeleton" style={{ width: `${40 - index * 4}%` }} />
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
