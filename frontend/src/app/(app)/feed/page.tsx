// The reader's home, All items: every followed feed's articles, newest first. The first page's read starts on the server
// and streams in with the HTML; the browser draws it.

import type { Metadata } from 'next';
import { Suspense } from 'react';
import { requireUser } from '@/features/auth/require-user';
import { readFirstPage, readUnreadOnly } from '@/features/items/items-server';
import { READER_HOME } from '@/lib/routes';
import { ListPage } from '../_components/list-page';

export const metadata: Metadata = { title: 'Your front page' };

export default function UserPage() {
    return (
        <div className="mx-auto flex w-full max-w-page flex-col gap-4 px-gutter py-12">
            <Suspense>
                <AllItems />
            </Suspense>
        </div>
    );
}

async function AllItems() {
    const firstPage = readFirstPage('all', null);

    await requireUser(READER_HOME);

    return <ListPage scope={{ kind: 'all' }} title="All items" color="var(--color-field-lemon)" firstPage={firstPage} unreadOnly={await readUnreadOnly()} />;
}
