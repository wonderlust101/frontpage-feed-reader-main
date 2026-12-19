// Unknown addresses. The way on is All items for a reader with a session cookie (only its presence is checked, as the
// proxy does), the home page otherwise; the cookie is read under Suspense, so the rest of the page is static.

import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { Suspense } from 'react';
import { Logo } from '@/components/brand/logo';
import { PageNotice } from '@/components/feedback/page-notice';
import { TextLink } from '@/components/ui/text-link';
import { READER_HOME } from '@/lib/routes';
import { hasSessionCookie } from '@/lib/session-cookie';

export const metadata: Metadata = { title: "This page isn't here" };

const HOME_LINK = (
    <TextLink href="/" standalone className="self-start text-ui">
        Back to the home page
    </TextLink>
);

export default function NotFound() {
    return (
        <main id="main" className="flex flex-1 flex-col">
            <PageNotice title="This page isn't here" description="The link may be old, or the address has a typo." logo={<Logo size="md" />}>
                <Suspense fallback={HOME_LINK}>
                    <WayOn />
                </Suspense>
            </PageNotice>
        </main>
    );
}

async function WayOn() {
    const signedIn = hasSessionCookie(await headers());

    return signedIn ? (
        <TextLink href={READER_HOME} standalone className="self-start text-ui">
            Go to All items
        </TextLink>
    ) : (
        HOME_LINK
    );
}
