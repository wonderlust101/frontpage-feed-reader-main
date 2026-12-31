// Unknown addresses. The way on is All Items for a reader with a sign-in's cookies (only their presence is checked), the
// home page otherwise; the cookies are read under Suspense, so the rest of the page is static.

import type { Metadata, Route } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { Suspense } from 'react';
import { LonePage } from '@/components/feedback/error-page';
import { StatePage } from '@/components/feedback/state-page';
import { buttonClassName } from '@/components/ui/button';
import { HOME_NAME } from '@/lib/home-name';
import { READER_HOME } from '@/lib/routes';
import { hasSignInCookies } from '@/lib/session-cookie';

export const metadata: Metadata = { title: 'This Page Isn’t Here' };

const HOME_LINK = <WayOnLink href="/" label="Back to the Home Page" />;

export default function NotFound() {
    return (
        <LonePage>
            <StatePage tone="missing" kind="page" line="The link may be old, or a typo snuck in." isAlone>
                <Suspense fallback={HOME_LINK}>
                    <WayOn />
                </Suspense>
            </StatePage>
        </LonePage>
    );
}

async function WayOn() {
    return hasSignInCookies(await headers()) ? <WayOnLink href={READER_HOME} label={`Go to ${HOME_NAME}`} /> : HOME_LINK;
}

function WayOnLink({ href, label }: { href: Route; label: string }) {
    return (
        <Link href={href} className={buttonClassName('primary', 'justify-center max-sm:w-full', 'grow')}>
            {label}
        </Link>
    );
}
