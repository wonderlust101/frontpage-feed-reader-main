// The home, All items for a reader: every followed feed's articles, newest first, the first page streamed in with the
// HTML. A guest sees a placeholder until the guest feed is built.

import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { readVisitor } from '@/features/auth/read-visitor';
import { requireUser } from '@/features/auth/require-user';
import { readFirstPage, readUnreadOnly } from '@/features/items/items-server';
import { READER_HOME } from '@/lib/routes';
import { ReaderListPage } from '../_components/reader-list-page';

export const metadata: Metadata = { title: 'Your front page' };

export default function AllItemsPage() {
    return (
        <div className="mx-auto flex w-full max-w-page flex-col gap-4 px-gutter py-12">
            <Suspense>
                <AllItems />
            </Suspense>
        </div>
    );
}

async function AllItems() {
    if ((await readVisitor()) === 'guest')
        return <GuestFeed />;

    const firstPage = readFirstPage('all', null);

    await requireUser(READER_HOME);

    return <ReaderListPage scope={{ kind: 'all' }} title="All items" color="var(--color-field-lemon)" firstPage={firstPage} unreadOnly={await readUnreadOnly()} />;
}

function GuestFeed() {
    return (
        <>
            <h1 className="type-headline">Guest page (placeholder)</h1>
            <p>You are browsing as a guest. The sample feeds will load here.</p>
            <p>
                <Link href="/sign-up" className="underline">
                    Create an account
                </Link>{' '}
                to keep your feeds and categories.
            </p>
            <p>
                <Link href="/" className="underline">
                    Back to the home page
                </Link>
            </p>
        </>
    );
}
