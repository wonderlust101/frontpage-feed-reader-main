'use client';

// An account-only view as a guest sees it: a locked row that shows a preview of the feature, so a guest can see what an
// account adds without leaving the page. In the sidebar it opens beside the row; in the drawer it unfolds under it.

import Link from 'next/link';
import { buttonClassName } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import type { ShellPreview } from './nav-entries';
import { ShellMenu } from './shell-menu';

const TRIGGER_CLASSES = 'flex min-h-11 w-full items-center gap-3 rounded-toggle px-3 text-left text-ui font-medium text-ink-2 transition-colors duration-150 hover:bg-ink/6 hover:text-ink lg:min-h-10';

export function LockedView({ view }: { view: ShellPreview }) {
    return (
        <ShellMenu label={view.label} placement="row" triggerClassName={TRIGGER_CLASSES} trigger={<LockedTrigger view={view} />}>
            <LockedPreview view={view} />
        </ShellMenu>
    );
}

// In the drawer the rows sit at its foot, where a popover could only cover the rows above, so the preview unfolds in
// place instead and pushes the list. One at a time: the shared `name` makes the rows a native accordion.
export function LockedViewInline({ view }: { view: ShellPreview }) {
    return (
        <details name="shell-previews" className="group">
            {/* Open shows on the row itself, not only to screen readers: a tint and a chevron that turns. */}
            <summary className={`${TRIGGER_CLASSES} cursor-pointer list-none group-open:bg-ink/6 group-open:text-ink [&::-webkit-details-marker]:hidden`}>
                <LockedTrigger view={view} />
                <Icon name="expand" size="inline" className="-ml-1 flex-none transition-transform duration-150 group-open:rotate-180" />
            </summary>
            <div className="mx-1 mt-1 mb-2 rounded-panel border-[1.5px] border-control-edge bg-workspace p-4">
                <LockedPreview view={view} />
            </div>
        </details>
    );
}

function LockedTrigger({ view }: { view: ShellPreview }) {
    return (
        <>
            <Icon name={view.icon} />
            <span className="min-w-0 truncate">
                {view.label}
                <span className="sr-only">, with an account</span>
            </span>
            <span className="ml-auto flex">
                <Icon name="locked" size="inline" />
            </span>
        </>
    );
}

function LockedPreview({ view }: { view: ShellPreview }) {
    return (
        <>
            <div className="flex items-center gap-3">
                <span aria-hidden="true" className="grid size-10 flex-none place-items-center rounded-control bg-field-lemon text-on-field">
                    <Icon name={view.icon} />
                </span>
                <p className="font-display text-title leading-tight font-bold tracking-[-0.02em]">{view.label}</p>
            </div>
            <p className="mt-3 text-ui text-ink-2">{view.preview}</p>
            <p className="mt-3 flex items-center gap-1.5 text-meta font-semibold text-ink-2">
                <Icon name="locked" size="inline" />
                Comes with an account
            </p>
            <Link href={view.href} className={buttonClassName('primary', 'mt-4')}>
                Create account
            </Link>
        </>
    );
}
