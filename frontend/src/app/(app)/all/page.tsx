// The home, All Items: every followed feed's articles for a reader, or the whole catalogue's for a guest, newest first,
// the first page streamed in with the HTML.

import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { Suspense, ViewTransition } from 'react';
import { SectionSwitch } from '@/components/app-shell/section-switch';
import { VerifyEmailNotice } from '@/features/auth/components/verify-email-notice';
import { readVisitor } from '@/features/auth/read-visitor';
import { requireUser } from '@/features/auth/require-user';
import { parseVerifyDismissed, VERIFY_DISMISSED_COOKIE } from '@/features/auth/verify-dismissed';
import { readGuestFirstPage } from '@/features/guest/guest-server';
import { readFirstPage, readUnreadOnly } from '@/features/items/items-server';
import { readPreferences } from '@/features/preferences/preferences-server';
import { readSubscriptions } from '@/features/subscriptions/subscriptions-server';
import { FRONT_PAGE_TRANSITION } from '@/features/welcome/front-page-opening';
import { HOME_NAME } from '@/lib/home-name';
import { READER_HOME } from '@/lib/routes';
import { GuestListPage } from '../_components/guest-list-page';
import { ReaderListPage } from '../_components/reader-list-page';
import { TourNote } from '../_components/tour-note';
import { firstStop } from '../_lib/first-stop';
import { WelcomeHold } from './_components/welcome-hold';

export const metadata: Metadata = { title: 'Your Front Page' };

const ALL_ITEMS = { scope: { kind: 'all' }, title: HOME_NAME, color: 'var(--color-field-lemon)' } as const;

export default function AllItemsPage() {
    return (
        <ViewTransition {...FRONT_PAGE_TRANSITION}>
            <div className="front-page mx-auto flex w-full max-w-page flex-col gap-4 px-gutter py-12">
                <SectionSwitch className="-mt-9" />
                <Suspense fallback={<WelcomeHold />}>
                    <AllItems />
                </Suspense>
            </div>
        </ViewTransition>
    );
}

async function AllItems() {
    const unreadOnly = await readUnreadOnly();

    // With Unread only, the server can't know the device's read marks: the browser fills the skeleton in.
    if ((await readVisitor()) === 'guest')
        return <GuestListPage {...ALL_ITEMS} firstPage={unreadOnly ? Promise.resolve(null) : readGuestFirstPage(ALL_ITEMS.scope)} unreadOnly={unreadOnly} />;

    const firstPage = readFirstPage('all', null);

    // Beside the sign-in check, not after it; the read never rejects.
    const preferences = readPreferences();
    const user = await requireUser(READER_HOME);
    // Only a reader who hasn't seen the welcome waits for their subscriptions too; the shell's own reads are shared.
    const stop = await firstStop(await preferences, readSubscriptions);

    if (stop !== READER_HOME) {
        // Asked anew each time: Next would keep this answer for a minute, and send a reader who has just pressed Skip back.
        await connection();
        redirect(stop);
    }

    const isDismissed = parseVerifyDismissed((await cookies()).get(VERIFY_DISMISSED_COOKIE)?.value, user.id);

    // One note at a time, in one place.
    const tourNote = <TourNote page="front-page" />;

    return (
        <>
            {user.emailVerified || isDismissed ? tourNote : <VerifyEmailNotice userId={user.id} next={tourNote} />}
            <ReaderListPage {...ALL_ITEMS} firstPage={firstPage} unreadOnly={unreadOnly} />
        </>
    );
}
