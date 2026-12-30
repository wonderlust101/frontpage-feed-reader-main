'use client';

// "Mark N as read" for a list, under its title: a quiet button worded with the sidebar's own count, less what waits. On
// All Items it asks first (everything the reader follows); other lists mark at once, with the Undo toast.

import { useQuery } from '@tanstack/react-query';
import { use, useState } from 'react';
import { createPortal } from 'react-dom';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Icon } from '@/components/ui/icon';
import { unreadFor } from '@/features/items/item-counts';
import type { ItemScope } from '@/features/items/items-query';
import { useIsHydrated } from '@/lib/hooks/use-is-hydrated';
import { useArticlesFailed } from '../_hooks/use-articles-failed';
import { focusPageHeading } from '../_lib/focus-page-heading';
import { useReadActions } from '../_lib/shared-library';
import { useLibrarySource } from '../_lib/library-source';
import { UnreadCountContext } from '../_lib/unread-count';

interface MarkAllReadProps {
    scope: ItemScope;
    name: string;
    // How many of the unread arrived since the list was read, and so stay unread. null: some, how many isn't known.
    waiting?: number | null;
}

export function MarkAllRead({ scope, name, waiting = 0 }: MarkAllReadProps) {
    const source = useLibrarySource();
    const { markAllRead } = useReadActions();
    const { data: cachedUnread = 0 } = useQuery({ ...source.categories, select: (list) => unreadFor(scope, list) });
    const [isConfirming, setIsConfirming] = useState(false);
    // The dialog goes to the body (it can't sit in the counts line's paragraph), so only once there is a browser body.
    const isLive = useIsHydrated();
    // A guest's unread counts are worked out in the browser (the server drew 0), and may land before this page hydrates.
    const unread = source.isGuest && !isLive ? 0 : cachedUnread;
    const marking = unread - (waiting ?? 0);
    const { isLost } = use(UnreadCountContext);

    // Once marked, the button goes (nothing left to mark): focus goes to the page's title rather than falling to the body,
    // only when it was here or nowhere (a reader who has moved on keeps their place). Undo pressed in the toast lands
    // there too.
    function focusTitle() {
        focusPageHeading({ href: window.location.pathname });
    }

    async function mark() {
        cascadeReadDots();

        const marked = await markAllRead(scope, name, focusTitle, isLost || waiting === null ? null : marking);
        const active = document.activeElement;

        if (marked && (active === null || active === document.body || active.hasAttribute('data-mark-all-read')))
            focusTitle();
    }

    function confirm() {
        setIsConfirming(false);
        void mark();
    }

    // Not for articles that never came: the reader would clear what they haven't seen.
    const haveArticlesFailed = useArticlesFailed();
    const isIdle = haveArticlesFailed || (marking <= 0 && !isLost);
    // '': some, how many isn't known.
    const count = isLost ? 'All ' : waiting === null ? '' : `${Math.max(marking, 1).toLocaleString()} `;

    const [everything, some] = source.isGuest ? ['Everything here, on this device.', 'On this device only.'] : ['Everything in every feed you follow.', 'In every feed you follow.'];

    return (
        <>
            {/* Idle, it keeps its place, invisible (and out of the Tab order), so nothing beside it moves. */}
            <button
                type="button"
                data-mark-all-read
                aria-hidden={isIdle || undefined}
                onClick={() => (scope.kind === 'all' ? setIsConfirming(true) : void mark())}
                className={`inline-flex min-h-6 items-center gap-1.5 font-medium text-ink underline decoration-[1.5px] underline-offset-4 hover:decoration-[3px] pointer-coarse:relative pointer-coarse:before:absolute pointer-coarse:before:inset-x-0 pointer-coarse:before:-inset-y-2.5 max-sm:h-9 max-sm:rounded-control max-sm:border-[1.5px] max-sm:border-control-edge max-sm:px-3 max-sm:no-underline ${isIdle ? 'invisible' : ''}`}
            >
                <Icon name="mark-all-read" size="inline" />
                {/* One run each, so desktop's underline is unbroken. A phone shows "Mark read" in a bordered button (the count is
                    beside it), and its name starts with those words, as said aloud by voice control (WCAG 2.5.3). The server may
                    write the count in other digits, which must not cost the page the server drew. */}
                <span suppressHydrationWarning className="max-sm:hidden">Mark {count}as Read</span>
                <span className="sm:hidden">
                    Mark Read{!isLost && count && <span suppressHydrationWarning className="sr-only">, {count}unread</span>}
                </span>
            </button>
            {isLive && scope.kind === 'all' && createPortal(
                <ConfirmDialog open={isConfirming} title={`Mark ${waiting === 0 ? 'All ' : ''}${isLost ? '' : count}Unread Articles as Read?`} confirmLabel="Mark as Read" tone="primary" onConfirm={confirm} onCancel={() => setIsConfirming(false)}>
                    {waiting === 0 ? everything : `${some} New articles that aren’t on the page yet stay unread.`}
                </ConfirmDialog>,
                document.body,
            )}
        </>
    );
}

// The read dots in view clear down the screen, 30ms apart (the sixth and every one after it together), then the delay
// goes, so a single row read later clears at once.
function cascadeReadDots() {
    const dots = [...document.querySelectorAll<HTMLElement>('#main .read-dot:not([data-read])')].filter((dot) => {
        const { top, bottom } = dot.getBoundingClientRect();

        return bottom > 0 && top < window.innerHeight;
    });

    dots.forEach((dot, index) => dot.style.setProperty('--read-order', String(Math.min(index, 6))));
    setTimeout(() => dots.forEach((dot) => dot.style.removeProperty('--read-order')), 600);
}
