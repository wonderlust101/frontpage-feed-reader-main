// The devices row while its list is read: one device, as there is always this one, and as tall as the row that replaces it.
// Marked, so what is below waits unseen (components.css): more devices would push it down.

import { BAR } from './skeleton-bar';

export function DevicesSkeleton() {
    return (
        <div data-loading className="device">
            <span className="sr-only">Loading your devices…</span>
            <span aria-hidden="true" className="device-sticker -rotate-6 rounded-control bg-skeleton forced-colors:border" />
            <div aria-hidden="true" className="min-w-0">
                <p className="text-ui">
                    <span className={`${BAR} w-[9em]`} />
                </p>
                <p className="text-meta">
                    <span className={`${BAR} w-[13em]`} />
                </p>
            </div>
        </div>
    );
}
