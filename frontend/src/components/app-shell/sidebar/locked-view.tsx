'use client';

// An account-only view as a guest sees it: a locked row that shows a preview of the feature, so a guest can see what an
// account adds without leaving the page. In the sidebar it opens beside the row; in the drawer it unfolds under it.

import Link from 'next/link';
import type { KeyboardEvent } from 'react';
import { buttonClassName } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import type { ShellPreview } from '../nav-entries';
import { PopoverMenu } from '@/components/ui/popover-menu';

const TRIGGER_CLASSES = 'flex min-h-11 w-full items-center gap-3 rounded-toggle px-3 text-left text-ui font-medium text-ink-2 transition-colors duration-150 hover:bg-ink/6 hover:text-ink lg:min-h-10';

// The row stays tinted while its preview is open, so the preview beside it reads as this row's.
const OPEN_ROW_CLASSES = 'locked-trigger [&:has(+:popover-open)]:bg-ink/6 [&:has(+:popover-open)]:text-ink';

export function LockedView({ view }: { view: ShellPreview }) {
    const trigger = (
        <>
            <LockedTrigger view={view} />
            <Icon name="locked" size="inline" className="ml-auto flex-none" />
        </>
    );

    return (
        <PopoverMenu label={view.label} placement="row" triggerClassName={`${TRIGGER_CLASSES} ${OPEN_ROW_CLASSES}`} trigger={trigger}>
            <LockedPreview view={view} />
            <Link href={view.href} className={buttonClassName('primary', 'mt-4')}>
                Create account
            </Link>
        </PopoverMenu>
    );
}

// In the drawer a popover could only cover the rows around it, so the preview unfolds in place instead and pushes the
// list. Not an accordion: folding one row while another opens would move the tapped row out from under the thumb.
export function LockedViewInline({ view }: { view: ShellPreview }) {
    // Escape folds an open preview first and leaves the drawer open; cancelling the key stops the dialog's own close.
    function foldOnEscape(event: KeyboardEvent<HTMLDetailsElement>) {
        const details = event.currentTarget;

        if (event.key !== 'Escape' || !details.open)
            return;

        event.preventDefault();
        details.open = false;
        details.querySelector('summary')?.focus();
    }

    return (
        <details onKeyDown={foldOnEscape} className="group">
            {/* Open shows on the row itself, not only to screen readers: a tint and a chevron that turns. The chevron
                alone ends the row: the "With an account" heading and the row's name already say it is locked. */}
            <summary className={`${TRIGGER_CLASSES} locked-trigger cursor-pointer list-none group-open:bg-ink/6 group-open:text-ink [&::-webkit-details-marker]:hidden`}>
                <LockedTrigger view={view} />
                <Icon name="expand" size="inline" className="ml-auto flex-none transition-transform duration-150 group-open:rotate-180" />
            </summary>
            {/* No Create account here: with several open they would stack; the guest row's below is the one offer. */}
            <div className="mx-1 mt-1 mb-2 rounded-panel border-[1.5px] border-control-edge bg-workspace p-4">
                <LockedPreview view={view} />
            </div>
        </details>
    );
}

function LockedTrigger({ view }: { view: ShellPreview }) {
    return (
        <>
            <Icon name={view.icon} size="text" className="-mx-px" />
            {/* Parentheses, not a comma: the hidden text is absolutely positioned, so browsers put a space before it. */}
            <span className="min-w-0 truncate">
                {view.label}
                <span className="sr-only"> (with an account)</span>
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
        </>
    );
}
