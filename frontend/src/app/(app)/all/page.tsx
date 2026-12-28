// The home, All Items: every followed feed's articles for a reader, or the whole catalogue's for a guest, newest first,
// the first page streamed in with the HTML.

import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { Suspense } from 'react';
import { SectionSwitch } from '@/components/app-shell/section-switch';
import { VerifyEmailNotice } from '@/features/auth/components/verify-email-notice';
import { readVisitor } from '@/features/auth/read-visitor';
import { requireUser } from '@/features/auth/require-user';
import { parseVerifyDismissed, VERIFY_DISMISSED_COOKIE } from '@/features/auth/verify-dismissed';
import { readGuestFirstPage } from '@/features/guest/guest-server';
import { readFirstPage, readUnreadOnly } from '@/features/items/items-server';
import { HOME_NAME } from '@/lib/home-name';
import { READER_HOME } from '@/lib/routes';
import { GuestListPage } from '../_components/guest-list-page';
import { ReaderListPage } from '../_components/reader-list-page';
import { ReaderVerifyNotice } from '../_components/reader-verify-notice';

export const metadata: Metadata = { title: 'Your Front Page' };

const ALL_ITEMS = { scope: { kind: 'all' }, title: HOME_NAME, color: 'var(--color-field-lemon)' } as const;

export default function AllItemsPage() {
    return (
        <div className="mx-auto flex w-full max-w-page flex-col gap-4 px-gutter py-12">
            <SectionSwitch className="-mt-9" />
            <Suspense>
                <AllItems />
            </Suspense>
        </div>
    );
}

async function AllItems() {
    const unreadOnly = await readUnreadOnly();

    // With Unread only, the server can't know the device's read marks: the browser fills the skeleton in.
    if ((await readVisitor()) === 'guest')
        return <GuestListPage {...ALL_ITEMS} firstPage={unreadOnly ? Promise.resolve(null) : readGuestFirstPage(ALL_ITEMS.scope)} unreadOnly={unreadOnly} />;

    const firstPage = readFirstPage('all', null);

    const user = await requireUser(READER_HOME);
    const isDismissed = parseVerifyDismissed((await cookies()).get(VERIFY_DISMISSED_COOKIE)?.value, user.id);

    return (
        <>
            {!user.emailVerified && !isDismissed && <ReaderVerifyNotice user={user} />}
            <ReaderListPage {...ALL_ITEMS} firstPage={firstPage} unreadOnly={unreadOnly} />
        </>
    );
}
