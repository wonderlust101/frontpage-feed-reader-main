// What Frontpage keeps about people, who else sees it, and how to have it deleted. Every line describes what the code
// does: change the code, and this page and its date change with it.

import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Logo } from '@/components/brand/logo';
import { Stickers, type Sticker } from '@/components/brand/stickers';
import { Icon } from '@/components/ui/icon';
import { SkipLink } from '@/components/ui/skip-link';
import { BarWays } from '../_components/bar-ways';
import { LandingFooter } from '../_components/landing-footer';
import '../landing.css';

interface PartProps {
    title: string;
    children: ReactNode;
}

const UPDATED = { date: '2026-12-26', label: 'December 26, 2026' };

const CONTACT = 'privacy@readfrontpage.com';

const HISTORY = 'https://github.com/wonderlust101/frontpage-feed-reader-main/commits/development/frontend/src/app/(marketing)/privacy/page.tsx';

const SHORT_VERSION = [
    'No ads, no trackers and no analytics.',
    'We don’t sell your data.',
    'You can read without an account.',
    'Ask, and we’ll delete your account.',
];

const HELPERS = [
    { name: 'Vercel', job: 'Shows you the website' },
    { name: 'Railway', job: 'Runs our server' },
    { name: 'Neon', job: 'Stores the database' },
    { name: 'Resend', job: 'Sends our emails' },
];

const STICKERS: Sticker[] = [
    { shape: 'circle', field: 'var(--color-field-leaf)', icon: 'locked', size: '47cqi', x: '30%', y: '4%', tilt: -9, drift: ['0cqi', '-1cqi'] },
    { shape: 'pill', field: 'var(--color-field-sky)', icon: 'hide-read', label: 'No trackers', size: '5.75cqi', x: '8%', y: '60%', tilt: 5, drift: ['-1cqi', '0cqi'] },
];

const LINK = 'font-semibold wrap-anywhere underline decoration-1 underline-offset-4 hover:decoration-2';

export const metadata: Metadata = {
    title: 'Privacy',
    description: 'What Frontpage keeps about you, who else gets to see it, and how to have it deleted.',
    alternates: { canonical: '/privacy' },
};

export default function Privacy() {
    return (
        <div className="landing-page flex flex-1 flex-col">
            <SkipLink href="#content" className="focus:top-3 focus:left-3">
                Skip to Content
            </SkipLink>
            {/* The landing's bar, there from the start. Where that one gives up its room, this one scrolls away. */}
            <header
                data-shown
                className="landing-gutter landing-sticky static! flex h-15.5 print:hidden [@media(min-width:20rem)_and_(min-height:26rem)]:sticky!"
            >
                <Link href="/" className="landing-home" aria-label="Frontpage, home">
                    <Logo size="md" />
                </Link>
                <BarWays />
            </header>
            <main className="landing-gutter landing-main mx-auto w-full max-w-304 flex-1 pt-10 pb-14 sm:pt-16 lg:pt-22 lg:pb-28">
                <span id="content" tabIndex={-1} className="absolute" />
                <div className="grid items-center gap-x-16 pb-10 lg:grid-cols-[minmax(0,1fr)_20rem] lg:pb-16">
                    <div>
                        <h1 className="type-display text-balance wrap-anywhere">Privacy in Plain Words</h1>
                        <p className="mt-5 max-w-measure type-body text-ink-2">
                            Frontpage remembers your feeds and where you left off. This page says what we keep to do that, who else gets to see it,
                            and how to have it
                            deleted.
                        </p>
                        <p className="mt-4 text-meta text-muted">
                            Last updated <time dateTime={UPDATED.date}>{UPDATED.label}</time>
                        </p>
                    </div>
                    <div className="sticker-field relative h-52 [--sticker-edge-color:light-dark(var(--color-on-field),var(--color-paper))] max-lg:hidden">
                        <Stickers stickers={STICKERS} />
                    </div>
                </div>
                <section aria-labelledby="short-version">
                    <h2 id="short-version" className="sr-only">
                        The Short Version
                    </h2>
                    <ul className="grid gap-x-8 gap-y-3 border-y-2 border-ink py-6 sm:grid-cols-2 lg:grid-cols-4">
                        {SHORT_VERSION.map((line) => (
                            <li key={line} className="flex gap-2.5 text-ui font-semibold">
                                <Icon name="healthy" className="mt-0.5" />
                                {line}
                            </li>
                        ))}
                    </ul>
                </section>
                <Part title="Reading Without an Account">
                    <p>
                        What you’ve read, your colors and your layouts stay in your browser. We don’t save them. Clear this site’s data in your
                        browser and they’re gone.
                    </p>
                </Part>
                <Part title="When You Make an Account">
                    <p>We keep what the app needs to work:</p>
                    <ul className="grid list-[square] gap-2.5 pl-5">
                        <li>Your name, your email address and your password. The password is scrambled before we save it, so we can’t read it.</li>
                        <li>The feeds you follow, how you’ve sorted them, and which articles you’ve read.</li>
                        <li>Where you’re signed in: the browser and device, the IP address, and when you last used it.</li>
                    </ul>
                    {/* The 30 days are SESSION_DAYS in the backend's auth.service.ts. Nothing clears out an ended one. */}
                    <p>
                        You can see your sign-ins in Settings, under Account, and end any of them. One you haven’t used for 30 days stops working, but
                        its record stays
                        until your account is deleted.
                    </p>
                </Part>
                <Part title="The Feeds You Add">
                    <p>Our server collects your feeds, so the sites you follow see us and not you.</p>
                    <p>
                        Everyone who follows a feed shares one copy of it, and its address stays on our list after you unsubscribe. If a newsletter
                        gave you a private
                        address, treat it like a password and don’t add it here.
                    </p>
                </Part>
                <Part title="Pictures, Videos and Links">
                    <p>
                        Pictures in articles come through our server too. Videos and code demos are different. They load straight from YouTube, Vimeo,
                        CodePen or
                        CodeSandbox, so that site can see your IP address when you read an article with one in it.
                    </p>
                    <p>Once you follow a link out of Frontpage, the other site’s rules apply.</p>
                </Part>
                <Part title="Cookies">
                    <p>
                        One cookie keeps you signed in. A few more remember small choices, like showing only unread articles. None of them are for
                        ads, and none of them
                        follow you to other sites.
                    </p>
                </Part>
                <Part title="Emails From Us">
                    <p>
                        We write to confirm your address, to help when you forget your password, and to tell you when your password has changed. We
                        don’t have a
                        newsletter, which is an odd thing for a feed reader to admit.
                    </p>
                </Part>
                <Part title="Who Helps Us Run It">
                    <p>Four companies handle some of your data to do their job for us:</p>
                    <dl>
                        {HELPERS.map(({ name, job }) => (
                            <div key={name} className="flex flex-wrap gap-x-4 border-b border-edge py-2.5">
                                <dt className="w-[7em] font-semibold">{name}</dt>
                                <dd>{job}</dd>
                            </div>
                        ))}
                    </dl>
                    <p>
                        Our server also keeps a log of what it was asked for and when, with your account’s ID if you’re signed in. Your email and
                        password never go in it.
                    </p>
                </Part>
                <Part title="Get a Copy, or Delete It All">
                    <p>
                        Write to{' '}
                        <a href={`mailto:${CONTACT}`} className={LINK}>
                            {CONTACT}
                        </a>{' '}
                        from the email on your account. We’ll send you a copy of what we have, or delete your account and everything in it: your name,
                        email, feeds,
                        categories, read marks and sign-ins. Deleting can’t be undone.
                    </p>
                    <p>Got a question instead? The same address works.</p>
                </Part>
                <Part title="If This Page Changes">
                    <p>
                        We’ll update the date at the top. The page’s whole history is public in our{' '}
                        <a href={HISTORY} className={LINK}>
                            source code
                        </a>
                        , so you can see exactly what changed.
                    </p>
                </Part>
            </main>
            <div className="border-t-2 border-ink">
                <LandingFooter />
            </div>
        </div>
    );
}

function Part({ title, children }: PartProps) {
    return (
        <section className="grid gap-x-16 gap-y-3 py-8 not-last:rule-b lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)] lg:py-12">
            <h2 className="type-headline text-balance wrap-anywhere">{title}</h2>
            <div className="grid max-w-measure gap-4 type-body wrap-anywhere">{children}</div>
        </section>
    );
}
