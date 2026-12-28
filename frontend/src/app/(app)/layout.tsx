// The shell, the reader's or the guest's by the session cookie, streams in behind one <Suspense> (the request and a
// category page's URL both need one). Its reads never throw: error.tsx doesn't wrap this layout, nor the account menu.

import type { PageLayout } from '@frontpage/shared';
import type { Metadata } from 'next';
import { cookies, headers } from 'next/headers';
import { userAgent } from 'next/server';
import { Suspense, type ReactNode } from 'react';
import { AccountBoundary } from '@/features/auth/components/account-boundary';
import { GuestActions } from '@/features/auth/components/guest-actions';
import { GuestRow } from '@/features/auth/components/guest-row';
import { ACCOUNT_FEATURE_VIEWS } from '@/features/auth/account-features';
import { readVisitor } from '@/features/auth/read-visitor';
import { currentUser } from '@/features/auth/require-user';
import { parseVerifyDismissed, VERIFY_DISMISSED_COOKIE } from '@/features/auth/verify-dismissed';
import type { SearchSource } from '@/components/app-shell/search/search-results';
import { readCategories } from '@/features/categories/categories-server';
import { GUEST_LAYOUTS_COOKIE, parseGuestLayouts } from '@/features/guest/guest-layouts';
import { guestLists } from '@/features/guest/guest-library';
import { readGuestFeeds } from '@/features/guest/guest-server';
import { GUEST_CATEGORIES } from '@/features/categories/guest-categories';
import { parseSidebarSort, SIDEBAR_SORT_COOKIE } from '@/features/categories/sidebar-sort';
import { DAY_OPTIONS_COOKIE, parseDayOptions } from '@/features/items/day-options';
import { readPreferences } from '@/features/preferences/preferences-server';
import { readSubscriptions } from '@/features/subscriptions/subscriptions-server';
import { readerCategoryHref, SETTINGS_HOME } from '@/lib/routes';
import { GuestShell } from './_components/guest-shell';
import { ReaderAccountMenu } from './_components/reader-account-menu';
import { ReaderShell } from './_components/reader-shell';
import { ShellFallback } from './_components/shell-fallback';
import type { ServerClock } from './_lib/server-clock';
import { GUEST_SECTIONS } from './_lib/shell-sections';

// Neither visitor's pages are for search engines.
export const metadata: Metadata = { robots: { index: false, follow: false } };

const GUEST_SOURCES = GUEST_CATEGORIES.flatMap((category) => {
    const href = readerCategoryHref(category.id);

    return category.sources.map((source) => ({ href, name: source, detail: category.name, categoryHref: href }));
}) satisfies SearchSource[];

export default function AppLayout({ children }: LayoutProps<'/'>) {
    const account = (
        <AccountBoundary>
            <Suspense fallback={<span aria-hidden="true" className="block size-11 rounded-full bg-skeleton" />}>
                <Account />
            </Suspense>
        </AccountBoundary>
    );

    return (
        <Suspense fallback={<ShellFallback />}>
            <Visitor account={account}>{children}</Visitor>
        </Suspense>
    );
}

async function Visitor({ account, children }: { account: ReactNode; children: ReactNode }) {
    if ((await readVisitor()) === 'reader')
        return <Reader account={account}>{children}</Reader>;

    return <Guest>{children}</Guest>;
}

// As the reader's: the promise is made inside the boundary and unwrapped by the shell. A failed read of the feeds only
// leaves the lists out (this layout never throws); the browser asks for them again.
function Guest({ children }: { children: ReactNode }) {
    const lists = Promise.all([readGuestFeeds().catch(() => null), cookies()]).then(([feeds, jar]) =>
        guestLists(feeds, parseGuestLayouts(jar.get(GUEST_LAYOUTS_COOKIE)?.value)),
    );

    return (
        <GuestShell key="guest" lists={lists} sections={GUEST_SECTIONS} previews={ACCOUNT_FEATURE_VIEWS} sources={GUEST_SOURCES} account={<GuestRow />} headerEnd={<GuestActions />}>
            {children}
        </GuestShell>
    );
}

// The promise is made here, inside the boundary, and not awaited: the shell unwraps it, and the page renders meanwhile.
// The sidebar's sort comes with the lists, so the server draws them in that order. The reader's id keys the browser's
// cache, so another account in this tab never sees this one's lists; it is the session the account menu reads anyway.
function Reader({ account, children }: { account: ReactNode; children: ReactNode }) {
    // currentUser throws when the API can't say; here that only means no key, since this layout must never throw.
    const user = currentUser().catch(() => null);
    const lists = Promise.all([readCategories(), readSubscriptions(), readPreferences(), cookies(), headers(), user]).then(
        ([categories, subscriptions, preferences, jar, requestHeaders, reader]) => ({
            categories,
            subscriptions,
            preferences,
            sidebarSort: parseSidebarSort(jar.get(SIDEBAR_SORT_COOKIE)?.value),
            startLayout: startLayoutFor(requestHeaders),
            clock: clockFor(jar.get(DAY_OPTIONS_COOKIE)?.value),
            // Without an id (the session check failed), a key of its own: two such renders must never share a cache.
            readerKey: reader?.id ?? `unknown:${crypto.randomUUID()}`,
            // As the front page decides whether to show "Verify your email".
            verifyFor: reader && !reader.emailVerified && !parseVerifyDismissed(jar.get(VERIFY_DISMISSED_COOKIE)?.value, reader.id) ? reader.id : null,
        }),
    );

    return (
        <ReaderShell lists={lists} account={account}>
            {children}
        </ReaderShell>
    );
}

// A new reader starts with pictures on a phone; a tablet counts as a computer.
function startLayoutFor(requestHeaders: Headers): PageLayout {
    return userAgent({ headers: requestHeaders }).device.type === 'mobile' ? 'media' : 'list';
}

// What the lists' days and times are drawn by, once a visit has told the reader's zone.
function clockFor(cookie: string | undefined): ServerClock | null {
    const options = parseDayOptions(cookie);

    return options && { now: new Date(), options };
}

// Nothing when the session has ended; the page redirects.
async function Account() {
    const user = await currentUser();

    return user && <ReaderAccountMenu user={user} settingsHref={SETTINGS_HOME} />;
}
