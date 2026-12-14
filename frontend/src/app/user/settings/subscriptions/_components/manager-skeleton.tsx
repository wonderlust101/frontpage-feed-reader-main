// What Subscriptions shows while it checks who is signed in: the heading's and the rows' shapes, nothing to read yet.
// With `reservesNote` (a link that opens it ready to move feeds) it keeps the note's line, so the rows don't drop later.

import { MOVE_NOTE_HEIGHT } from './move-note';

export function ManagerSkeleton({ reservesNote = false }: { reservesNote?: boolean }) {
    return (
        <div aria-busy="true" aria-label="Loading your subscriptions" data-skeleton className="flex flex-col gap-6">
            <div className="h-9 w-64 rounded-control bg-skeleton" />
            <div className="h-9 w-full max-w-xl rounded-control bg-skeleton" />
            {reservesNote && <div className={MOVE_NOTE_HEIGHT} />}
            <div className="rule-t flex flex-col">
                {Array.from({ length: 6 }, (_, index) => (
                    <div key={index} className="flex h-12 items-center gap-3 border-b border-rule-soft px-2">
                        <span className="size-5 rounded-tag bg-skeleton" />
                        <span className="h-4 rounded-full bg-skeleton" style={{ width: `${40 - index * 4}%` }} />
                    </div>
                ))}
            </div>
        </div>
    );
}
