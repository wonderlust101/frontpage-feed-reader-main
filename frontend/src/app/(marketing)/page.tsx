// The landing page: what Frontpage is, a sample front page to flip through, three features, and the way on (try it as a
// guest, create an account, or sign in). Prerendered; only the signed-in swaps wait for the request's cookie.

import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { Suspense, type ReactNode } from 'react';
import { Logo } from '@/components/brand/logo';
import { Stickers, type Sticker } from '@/components/brand/stickers';
import { buttonClassName } from '@/components/ui/button';
import { SkipLink } from '@/components/ui/skip-link';
import { hasSessionCookie } from '@/lib/session-cookie';
import { READER_HOME } from '@/lib/routes';
import { SITE_NAME } from '@/lib/site';
import { Features } from './_components/features';
import { SampleSlice } from './_components/sample-slice';
import { SeenOnce } from './_components/seen-once';
import { SessionSwap, SwapStack } from './_components/session-swap';
import { TryItNowLabel } from './_components/try-it-now-label';

const TITLE = `${SITE_NAME}: everything you follow, on one page`;
const DESCRIPTION = 'Blogs, newsletters and news sites on one page, sorted into color-coded categories and easy to read.';

export const metadata: Metadata = {
    title: { absolute: TITLE },
    description: DESCRIPTION,
    alternates: { canonical: '/' },
    openGraph: { type: 'website', url: '/', siteName: SITE_NAME, title: TITLE, description: DESCRIPTION },
    twitter: { card: 'summary_large_image', title: TITLE, description: DESCRIPTION },
};

// A text link with a 44px-tall hit area that doesn't change the line.
// Links to the reader never prefetch: a signed-out visitor keeps them in the page (hidden), and a prefetch made without
// a session would be cached as the signed-out answer.
const TEXT_LINK = 'inline-block -mx-1 -my-3 px-1 py-3 text-ui font-semibold underline decoration-1 underline-offset-4 hover:decoration-2';

const CAUGHT_UP: Sticker[] = [
    { shape: 'pill', field: 'var(--color-field-leaf)', icon: 'mark-read', label: 'All caught up', size: 'min(1.6rem, 8.4cqi)', x: '0', y: '0', tilt: -4, drift: ['0', '0'] },
];

export default function Home() {
    return (
        <div className="landing-page flex flex-1 flex-col">
            <SkipLink href="#main" className="focus:top-3 focus:left-3">
                Skip to content
            </SkipLink>
            <header className="landing-gutter landing-bar">
                <Link href="/" aria-label="Frontpage, home" className="landing-home">
                    <Logo size="md" />
                </Link>
                <SessionSwap
                    className="justify-items-end"
                    signedOut={
                        <Link href="/sign-in" className={TEXT_LINK}>
                            Sign in
                        </Link>
                    }
                    signedIn={
                        <Link href={READER_HOME} prefetch={false} className={TEXT_LINK}>
                            Your page
                        </Link>
                    }
                />
            </header>
            <main id="main" tabIndex={-1} className="flex flex-col outline-none">
                <section className="landing-gutter landing-hero" aria-labelledby="hero-title">
                    <h1 id="hero-title" className="landing-headline">
                        Everything you{' '}
                        <span className="landing-label" style={{ background: 'var(--color-field-sky)', rotate: '-3deg' }}>
                            follow,
                        </span>{' '}
                        on{' '}
                        <span className="landing-label" style={{ background: 'var(--color-field-leaf)', rotate: '2deg' }}>
                            one page.
                        </span>
                    </h1>
                    <p className="max-w-[34rem] text-body text-ink-2">
                        Blogs, newsletters and news sites, together at last. Sort them into color-coded categories, see what&rsquo;s new at a glance, and
                        read without the clutter.
                    </p>
                    <SessionSwap className="justify-items-center" signedOut={<StartButtons />} signedIn={<OpenButton />} />
                    <SessionSwap
                        className="justify-items-center"
                        signedOut={<p className="landing-account-line">No sign-up to look around. An account keeps your feeds and what you&rsquo;ve read, on every device.</p>}
                        signedIn={<p className="landing-account-line">You&rsquo;re signed in. Pick up where you left off.</p>}
                    />
                </section>
                <SampleSlice />
                <Features />
                <section className="landing-gutter landing-closing">
                    <SeenOnce className="landing-caught-up">
                        <Stickers stickers={CAUGHT_UP} className="stickers-pile stickers-arrive" />
                    </SeenOnce>
                    <SessionSwap
                        className="justify-items-center"
                        signedOut={<h2 className="landing-closing-title">That&rsquo;s the tour. Your turn.</h2>}
                        signedIn={<h2 className="landing-closing-title">Welcome back. Your page is ready.</h2>}
                    />
                    <SessionSwap
                        className="justify-items-center"
                        signedOut={<p className="landing-closing-line">Look around with sample feeds, no account needed. Make an account when you want to keep yours.</p>}
                        signedIn={<p className="landing-closing-line">You&rsquo;re signed in. Your page keeps everything you&rsquo;ve added.</p>}
                    />
                    <SessionSwap className="justify-items-center" signedOut={<StartButtons />} signedIn={<OpenButton />} />
                </section>
            </main>
            <footer className="landing-gutter landing-footer">
                <span className="flex flex-wrap items-center gap-3">
                    <Link href="/" aria-label="Frontpage, home" className="landing-home">
                        <Logo size="sm" />
                    </Link>
                    <span className="text-muted">For people who follow too many sites. &copy; 2026</span>
                </span>
                <nav aria-label="Footer" className="ml-auto flex flex-wrap justify-end gap-5">
                    <Suspense fallback={<FooterLinks isSignedIn={false} />}>
                        <ResolvedFooterLinks />
                    </Suspense>
                </nav>
            </footer>
        </div>
    );
}

function StartButtons() {
    return (
        <div className="landing-buttons">
            <TryItNowLink />
            <Link href="/sign-up" className={buttonClassName('secondary', '', 'large')}>
                Create an account
            </Link>
        </div>
    );
}

function OpenButton() {
    return (
        <div className="landing-buttons">
            <Link href={READER_HOME} prefetch={false} className={buttonClassName('primary', '', 'large')}>
                Open your front page
            </Link>
        </div>
    );
}

function TryItNowLink({ className = '' }: { className?: string }) {
    return (
        <Link href={READER_HOME} className={className || buttonClassName('primary', '', 'large')}>
            <TryItNowLabel />
        </Link>
    );
}

async function ResolvedFooterLinks() {
    return <FooterLinks isSignedIn={hasSessionCookie(await headers())} />;
}

// Signed in, Try it now's slot goes away. It comes first and the links line up at the footer's end at every width, so
// nothing else moves, and the reading order is the order on screen.
function FooterLinks({ isSignedIn }: { isSignedIn: boolean }): ReactNode {
    return (
        <>
            {!isSignedIn && <TryItNowLink className={TEXT_LINK} />}
            <SwapStack
                isSignedIn={isSignedIn}
                signedOut={
                    <Link href="/sign-in" className={TEXT_LINK}>
                        Sign in
                    </Link>
                }
                signedIn={
                    <Link href={READER_HOME} prefetch={false} className={TEXT_LINK}>
                        Your page
                    </Link>
                }
            />
        </>
    );
}
