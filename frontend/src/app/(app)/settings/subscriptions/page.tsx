// Settings › Subscriptions. The rows come from the shell's library (already loaded), so the page only waits to know
// who is signed in; the manager reads the URL, which also needs a <Suspense> above it.

import type { Metadata } from 'next';
import { Suspense } from 'react';
import { requireUser } from '@/features/auth/require-user';
import { SUBSCRIPTIONS_PAGE } from '@/lib/routes';
import { ManagerSkeleton } from './_components/manager-skeleton';
import { SubscriptionsManager } from './_components/subscriptions-manager';
import { ArrivedOffer, TourOffer } from './_components/tour-offer';

export const metadata: Metadata = { title: 'Subscriptions' };

export default function SubscriptionsPage() {
    return (
        <div className="mx-auto flex w-full max-w-page flex-col px-gutter py-10">
            <Suspense
                fallback={
                    <>
                        <TourOffer hasJob={false} />
                        <ManagerSkeleton />
                    </>
                }
            >
                <SignedIn />
            </Suspense>
        </div>
    );
}

async function SignedIn() {
    await requireUser(SUBSCRIPTIONS_PAGE);

    return (
        <>
            <ArrivedOffer />
            <SubscriptionsManager />
        </>
    );
}
