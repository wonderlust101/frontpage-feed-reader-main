'use client';

// The home's reminder for a reader who hasn't verified their email. Its one-row layout starts at 32em of its own text, not
// the screen's width: the sidebar takes a share, and large text needs the stacked layout sooner.

import Link from 'next/link';
import { useRef, useState, type ReactNode } from 'react';
import { buttonClassName } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { isVerifyDismissedInBrowser, verifyDismissedCookie } from '../verify-dismissed';

// In px, not rem: with the browser's own text size doubled, 88px squares would leave a phone's title no room.
const SQUARE = 'inline-flex size-[44px] items-center justify-center';

// `next`: what takes its place once it is closed, so there are never two notes.
export function VerifyEmailNotice({ userId, next }: { userId: string; next?: ReactNode }) {
    const noticeRef = useRef<HTMLElement>(null);
    // The browser's cookie wins over a page cached before Dismiss.
    const [isDismissed, setIsDismissed] = useState(() => isVerifyDismissedInBrowser(userId));

    if (isDismissed)
        return next;

    function dismiss() {
        document.cookie = verifyDismissedCookie(userId);
        // The button goes with the notice, so this page's title takes focus. Looked up beside the notice: Next keeps the pages
        // the reader left in the document, hidden, each with an h1 of its own.
        noticeRef.current?.parentElement?.querySelector<HTMLElement>('h1')?.focus();
        setIsDismissed(true);
    }

    return (
        <section ref={noticeRef} aria-label="Email verification" className="@container mb-2 rounded-control border-[1.5px] border-control-edge bg-control-fill text-ui">
            <div className="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 p-3 text-ink @min-[32em]:grid-cols-[auto_1fr_auto_auto]">
                <span className={`${SQUARE} rounded-control border-2 border-on-field bg-field-lemon text-on-field @min-[32em]:row-span-2`}>
                    <Icon name="newsletter" size="action" />
                </span>
                <strong className="font-semibold @min-[32em]:self-end">Verify your email</strong>
                <p className="col-span-full row-start-2 mt-2 @min-[32em]:col-span-1 @min-[32em]:col-start-2 @min-[32em]:mt-0 @min-[32em]:self-start">
                    So we can reach you for things like password resets.
                </p>
                <Link
                    href="/verify-email"
                    className={buttonClassName('secondary', 'col-span-full row-start-3 mt-3 justify-center @min-[32em]:col-span-1 @min-[32em]:col-start-3 @min-[32em]:row-span-2 @min-[32em]:row-start-1 @min-[32em]:mt-0', 'grow')}
                >
                    Verify Email
                </Link>
                <button
                    type="button"
                    onClick={dismiss}
                    aria-label="Dismiss email reminder"
                    className={`${SQUARE} col-start-3 row-start-1 -mr-1 rounded-toggle hover:bg-ink/10 @min-[32em]:col-start-4 @min-[32em]:row-span-2`}
                >
                    <Icon name="dismiss" size="action" />
                </button>
            </div>
        </section>
    );
}
