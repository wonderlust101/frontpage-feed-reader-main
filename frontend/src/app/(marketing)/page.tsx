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
import './landing.css';

const TITLE = `${SITE_NAME}: All the News You Asked For`;
const DESCRIPTION =
    'Get your favorite blogs, newsletters and news sites on one page. Sort them into color-coded categories, spot what’s new at a glance, and read without the clutter.';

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
                Skip to Content
            </SkipLink>
            <header className="landing-gutter landing-bar">
                <Link href="/" aria-label="Frontpage, home" className="landing-home">
                    <Logo size="md" />
                </Link>
                <SessionSwap
                    className="justify-items-end"
                    signedOut={
                        <Link href="/sign-in" className={TEXT_LINK}>
                            Sign In
                        </Link>
                    }
                    signedIn={
                        <Link href={READER_HOME} prefetch={false} className={TEXT_LINK}>
                            Your Front Page
                        </Link>
                    }
                />
            </header>
            <main id="main" tabIndex={-1} className="flex flex-col outline-none">
                <section className="landing-gutter landing-hero" aria-labelledby="hero-title">
                    <h1 id="hero-title" className="landing-headline">
                        All the{' '}
                        <span className="landing-label" style={{ background: 'var(--color-field-sky)', rotate: '-3deg' }}>
                            News
                        </span>{' '}
                        You{' '}
                        <span className="landing-label" style={{ background: 'var(--color-field-leaf)', rotate: '2deg' }}>
                            Asked For.
                        </span>
                    </h1>
                    <p className="max-w-[34rem] text-body text-ink-2">
                        Frontpage gets your favorite blogs, newsletters and news sites to move in together. Sort them into color-coded categories, spot
                        what&rsquo;s new at a glance, and read without the clutter. Your forty open tabs can take the day off.
                    </p>
                    <SessionSwap className="justify-items-center" signedOut={<StartButtons />} signedIn={<OpenButton />} />
                    <SessionSwap
                        className="justify-items-center"
                        signedOut={<p className="landing-account-line">No sign-up needed to look around. With an account you can add your own feeds, and it remembers what you&rsquo;ve read on every device.</p>}
                        signedIn={<p className="landing-account-line">You&rsquo;re already signed in, so go on through and pick up where you left off.</p>}
                    />
                </section>
                <SampleSlice />
                <Features />
                <section className="landing-gutter landing-closing">
                    <SeenOnce className="landing-caught-up">
                        <Stickers stickers={CAUGHT_UP} className="stickers-pile stickers-arrive" />
                    </SeenOnce>
                    <h2 className="landing-closing-title">
                        Enough About Us. <br />
                        Go Read Something.
                    </h2>
                    <SessionSwap
                        className="justify-items-center"
                        signedOut={
                            <p className="landing-closing-line">
                                Open a page we&rsquo;ve already filled with real feeds, no account needed. With an account you can add the sites you
                                like, and we&rsquo;ll remember what you&rsquo;ve read on every device.
                            </p>
                        }
                        signedIn={<p className="landing-closing-line">Everything you follow is right where you left it.</p>}
                    />
                    <SessionSwap className="justify-items-center" signedOut={<StartButtons />} signedIn={<OpenButton />} />
                </section>
            </main>
            <footer className="landing-gutter landing-footer">
                <span className="flex flex-wrap items-center gap-3">
                    <Link href="/" aria-label="Frontpage, home" className="landing-home">
                        <Logo size="sm" />
                    </Link>
                    <span className="text-muted">For people who follow too many sites, and plan to follow more. &copy; 2026</span>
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
                Create an Account
            </Link>
        </div>
    );
}

function OpenButton() {
    return (
        <div className="landing-buttons">
            <Link href={READER_HOME} prefetch={false} className={buttonClassName('primary', '', 'large')}>
                Open Your Front Page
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
                        Sign In
                    </Link>
                }
                signedIn={
                    <Link href={READER_HOME} prefetch={false} className={TEXT_LINK}>
                        Your Front Page
                    </Link>
                }
            />
        </>
    );
}
