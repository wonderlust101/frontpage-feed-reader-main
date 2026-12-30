// Settings › Reading. Every setting lives on this device, so the page prerenders whole and nothing shifts; only the
// session check waits, in its own <Suspense>, and sends an ended session through /signed-out (the proxy checks the cookie only).

import type { Metadata } from 'next';
import { Suspense } from 'react';
import { requireUser } from '@/features/auth/require-user';
import { READING_PAGE } from '@/lib/routes';
import { ReadingSettings } from './_components/reading-settings';
import './_components/reading.css';

export const metadata: Metadata = { title: 'Reading' };

export default function ReadingPage() {
    return (
        <div className="mx-auto flex w-full max-w-page flex-col px-gutter py-10">
            <Suspense>
                <SessionCheck />
            </Suspense>
            <ReadingSettings />
        </div>
    );
}

async function SessionCheck() {
    await requireUser(READING_PAGE);

    return null;
}
