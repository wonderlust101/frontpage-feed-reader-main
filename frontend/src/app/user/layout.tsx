// The shell streams in behind one <Suspense> (the request and a category page's URL both need one). Its reads never
// throw: this route's error.tsx doesn't wrap its own layout, so the account menu has its own boundary too.

import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { Suspense, type ReactNode } from 'react';
import { AccountBoundary } from '@/features/auth/components/account-boundary';
import { AccountMenu } from '@/features/auth/components/account-menu';
import { currentUser } from '@/features/auth/require-user';
import { readCategories } from '@/features/categories/categories-server';
import { parseSidebarSort, SIDEBAR_SORT_COOKIE } from '@/features/categories/sidebar-sort';
import { readPreferences } from '@/features/preferences/preferences-server';
import { readSubscriptions } from '@/features/subscriptions/subscriptions-server';
import { SUBSCRIPTIONS_PAGE } from '@/lib/routes';
import { ReaderShell, ReaderShellFallback } from './_components/reader-shell';

export const metadata: Metadata = { robots: { index: false } };

export default function UserLayout({ children }: LayoutProps<'/user'>) {
    const account = (
        <AccountBoundary>
            <Suspense fallback={<span aria-hidden="true" className="block size-11 rounded-full bg-skeleton" />}>
                <Account />
            </Suspense>
        </AccountBoundary>
    );

    return (
        <Suspense fallback={<ReaderShellFallback account={account} />}>
            <Reader account={account}>{children}</Reader>
        </Suspense>
    );
}

// The promise is made here, inside the boundary, and not awaited: the shell unwraps it, and the page renders meanwhile.
// The sidebar's sort comes with the lists, so the server draws them in that order. The reader's id keys the browser's
// cache, so another account in this tab never sees this one's lists; it is the session the account menu reads anyway.
function Reader({ account, children }: { account: ReactNode; children: ReactNode }) {
    // currentUser throws when the API can't say; here that only means no key, since this layout must never throw.
    const user = currentUser().catch(() => null);
    const lists = Promise.all([readCategories(), readSubscriptions(), readPreferences(), cookies(), user]).then(
        ([categories, subscriptions, preferences, jar, reader]) => ({
            categories,
            subscriptions,
            preferences,
            sidebarSort: parseSidebarSort(jar.get(SIDEBAR_SORT_COOKIE)?.value),
            // Without an id (the session check failed), a key of its own: two such renders must never share a cache.
            readerKey: reader?.id ?? `unknown:${crypto.randomUUID()}`,
        }),
    );

    return (
        <ReaderShell lists={lists} account={account}>
            {children}
        </ReaderShell>
    );
}

// Nothing when the session has ended; the page redirects.
async function Account() {
    const user = await currentUser();

    return user && <AccountMenu user={user} settingsHref={SUBSCRIPTIONS_PAGE} />;
}
