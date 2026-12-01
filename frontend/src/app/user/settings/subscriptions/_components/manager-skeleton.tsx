// What Subscriptions shows while it checks who is signed in: the heading's and the rows' shapes, nothing to read yet.

export function ManagerSkeleton() {
    return (
        <div aria-busy="true" aria-label="Loading your subscriptions" className="flex flex-col gap-6">
            <div className="h-9 w-64 rounded-control bg-skeleton" />
            <div className="h-9 w-full max-w-xl rounded-control bg-skeleton" />
            <div className="flex flex-col border-t-[1.5px] border-ink">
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
