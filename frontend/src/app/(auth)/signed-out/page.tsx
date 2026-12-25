import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SessionEnd } from './_components/session-end';

export const metadata: Metadata = { title: 'Signing Out', robots: { index: false } };

// Public: never calls requireUser, as it is where an invalid session ends.
export default function SignedOutPage() {
    return (
        <main id="main" className="flex flex-1 items-center justify-center px-gutter">
            <Suspense>
                <SessionEnd />
            </Suspense>
        </main>
    );
}
