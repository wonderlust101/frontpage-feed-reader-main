import type { Metadata } from 'next';
import { Suspense } from 'react';
import { EndSession } from './_components/end-session';

export const metadata: Metadata = { title: 'Signing out', robots: { index: false } };

// Public: never calls requireUser, as it is where an invalid session ends.
export default function SignedOutPage() {
    return (
        <main id="main" className="flex flex-1 items-center justify-center px-gutter">
            <Suspense>
                <EndSession />
            </Suspense>
        </main>
    );
}
