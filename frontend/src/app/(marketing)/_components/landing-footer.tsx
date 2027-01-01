// The footer of the public pages: who it is for, who made it, and the way back in for a reader.

import { headers } from 'next/headers';
import Link from 'next/link';
import { Suspense } from 'react';
import { Logo } from '@/components/brand/logo';
import { hasSignInCookies } from '@/lib/session-cookie';
import { TEXT_LINK } from '../_lib/text-link';
import { ReaderLink } from './reader-link';
import { SignInLink } from './sign-in-link';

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
                <Link href="/privacy" prefetch={false} className={TEXT_LINK}>
                    Privacy
                </Link>
            </p>
        </footer>
    );
}

async function ResolvedFooterLinks() {
    return <FooterLinks isSignedIn={hasSignInCookies(await headers())} />;
}

// The links end at the footer's edge, under the header's, so when they change nothing else moves.
function FooterLinks({ isSignedIn }: { isSignedIn: boolean }) {
    if (isSignedIn)
        return <ReaderLink label="Your Front Page" isText className={TEXT_LINK} />;

    // No Try It Now: the big one is right above, and the bar has it too.
    return (
        <SignInLink />
    );
}
