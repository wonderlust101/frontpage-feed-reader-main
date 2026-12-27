// The page's footer: who it is for, who made it, and the ways in once more.

import { headers } from 'next/headers';
import Link from 'next/link';
import { Suspense } from 'react';
import { Logo } from '@/components/brand/logo';
import { hasSessionCookie } from '@/lib/session-cookie';
import { TEXT_LINK } from '../_lib/text-link';
import { OpeningLabel } from './opening-label';
import { ReaderLink } from './reader-link';
import { TryItNowLink } from './try-it-now-link';

export function LandingFooter() {
    return (
        <footer className="landing-gutter landing-footer">
            <span className="flex flex-wrap items-center gap-3">
                {/* As in the bar (landing-header.tsx). */}
                <a href="#content" aria-label="Frontpage, back to the top" className="landing-home">
                    <Logo size="sm" />
                </a>
                <span className="text-muted">For people who follow too many sites, and plan to follow more. &copy; 2026</span>
            </span>
            <nav aria-label="Footer" className="landing-footer-ways">
                <Suspense fallback={<FooterLinks isSignedIn={false} />}>
                    <ResolvedFooterLinks />
                </Suspense>
            </nav>
            <p className="landing-credits">
                <span>
                    Made by{' '}
                    <a href="https://sergei-borja.dev" className={TEXT_LINK}>
                        Sergei Borja
                    </a>
                </span>
                <a href="https://github.com/wonderlust101/frontpage-feed-reader-main" className={TEXT_LINK}>
                    Source Code
                </a>
            </p>
        </footer>
    );
}

async function ResolvedFooterLinks() {
    return <FooterLinks isSignedIn={hasSessionCookie(await headers())} />;
}

// The links end at the footer's edge, under the header's, so when they change nothing else moves.
function FooterLinks({ isSignedIn }: { isSignedIn: boolean }) {
    if (isSignedIn)
        return <ReaderLink label="Your Front Page" isText className={TEXT_LINK} />;

    return (
        <>
            <TryItNowLink isText className={TEXT_LINK} />
            <Link href="/sign-in" prefetch={false} className={TEXT_LINK}>
                <OpeningLabel isText>Sign In</OpeningLabel>
            </Link>
        </>
    );
}
