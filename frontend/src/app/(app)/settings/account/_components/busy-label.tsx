// A button's two labels in one cell: it is as wide as the wider one, so it never changes while it works.

import { Icon } from '@/components/ui/icon';

export function BusyLabel({ isBusy, label, busyLabel }: { isBusy: boolean; label: string; busyLabel: string }) {
    return (
        <span className="grid items-center justify-items-center">
            <span aria-hidden={isBusy || undefined} className={`col-start-1 row-start-1 ${isBusy ? 'invisible' : ''}`}>
                {label}
            </span>
            <span aria-hidden={!isBusy || undefined} className={`col-start-1 row-start-1 inline-flex items-center gap-2 ${isBusy ? '' : 'invisible'}`}>
                {/* Still while unseen: it would turn for as long as the form is on the page. */}
                <Icon name="loading" className={isBusy ? 'motion-safe:animate-spin' : ''} />
                {busyLabel}
            </span>
        </span>
    );
}
