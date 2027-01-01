// What Frontpage keeps about people, who else sees it, and how to delete it. Every line describes what the code
// does: change the code, and this page and its date change with it.

import { OLD_EMAIL_DAYS, UNUSED_FEED_DAYS } from '@frontpage/shared';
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

const UPDATED = { date: '2027-01-01', label: 'January 1, 2027' };

const HISTORY = 'https://github.com/wonderlust101/frontpage-feed-reader-main/commits/development/frontend/src/app/(marketing)/privacy/page.tsx';

const SHORT_VERSION = [
    'No ads, trackers or analytics.',
    'Your data isn’t for sale.',
    'You don’t need an account to read.',
    'You can delete your account whenever you like.',
];

const HELPERS = [
    { name: 'Vercel', job: 'Hosts the website' },
    { name: 'Railway', job: 'Hosts our server' },
    { name: 'Neon', job: 'Stores our database' },
    { name: 'Resend', job: 'Sends our emails' },
];

const STICKERS: Sticker[] = [
    { shape: 'circle', field: 'var(--color-field-leaf)', icon: 'locked', size: '47cqi', x: '30%', y: '4%', tilt: -9, drift: ['0cqi', '-1cqi'] },
    { shape: 'pill', field: 'var(--color-field-sky)', icon: 'hide-read', label: 'No trackers', size: '5.75cqi', x: '8%', y: '60%', tilt: 5, drift: ['-1cqi', '0cqi'] },
];

const LINK = 'font-semibold wrap-anywhere underline decoration-1 underline-offset-4 hover:decoration-2';

export const metadata: Metadata = {
    title: 'Privacy',
    description: 'What Frontpage keeps about you, who else sees it, and how to delete it.',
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
                            Frontpage has to remember a few things about you, like which feeds you follow and where you left off. Here’s what we keep,
                            who else sees it, and how to delete it.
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
                        What you’ve read stays in your browser, and so do the colors and layouts you pick. We don’t save any of it. If you clear this
                        site’s data, it’s gone.
                    </p>
                </Part>
                <Part title="When You Make an Account">
                    <p>Then we need to keep a bit more:</p>
                    <ul className="grid list-[square] gap-2.5 pl-5">
                        <li>Your name, email address and password. We scramble the password before saving it, so even we can’t read it.</li>
                        <li>The feeds you follow, how you’ve sorted them, and which articles you’ve read.</li>
                        <li>Where you’re signed in: which browser and device, its IP address, and roughly when you last used it.</li>
                    </ul>
                    <p>If you change your email, we keep the old one for {OLD_EMAIL_DAYS} days, so you can get your account back if it wasn’t you.</p>
                    {/* The 30 days are SESSION_DAYS in the backend's auth.service.ts. Nothing clears out an ended one. */}
                    <p>
                        You can see where you’re signed in under Settings, then Account, and sign out your other devices there. One you don’t use for
                        30 days gets signed out by itself, but we keep a record of it until your account is deleted.
                    </p>
                </Part>
                <Part title="The Feeds You Add">
                    <p>Our server picks up your feeds for you, so the sites you follow see us, not you.</p>
                    {/* A bookmarked article keeps its feed as well (feeds.cleanup.ts): say so here once readers can bookmark. */}
                    <p>
                        We keep one copy of each feed for everyone who follows it. If you unsubscribe or delete your account and nobody else follows
                        it, we delete it about {UNUSED_FEED_DAYS} days later, unless it’s one of the feeds we suggest. Even so, if a newsletter gave
                        you a private feed address, treat it like a password and don’t add it here.
                    </p>
                </Part>
                <Part title="Pictures, Videos and Links">
                    <p>
                        Pictures in articles come through our server too. Videos and code demos don’t. They load straight from YouTube, Vimeo, CodePen
                        or CodeSandbox, so if you open an article with one in it, that site can see your IP address.
                    </p>
                    <p>If you click through to another site, its own privacy rules apply.</p>
                </Part>
                <Part title="Cookies">
                    <p>
                        Two keep you signed in, and a few others remember small things, like showing only unread articles, or your time zone. We don’t
                        use any for ads, or to follow you around the web.
                    </p>
                </Part>
                <Part title="Emails From Us">
                    <p>
                        We’ll email you a code to confirm your address, a link if you forget your password, a heads-up when your password or email changes, and
                        a goodbye if you delete your account. Those last two only go to an address you’ve confirmed. There’s no newsletter, which is a
                        little odd for a feed reader.
                    </p>
                </Part>
                <Part title="Who Helps Us Run It">
                    <p>These four companies each handle some of your data for us:</p>
                    <dl>
                        {HELPERS.map(({ name, job }) => (
                            <div key={name} className="flex flex-wrap gap-x-4 border-b border-edge py-2.5">
                                <dt className="w-[7em] font-semibold">{name}</dt>
                                <dd>{job}</dd>
                            </div>
                        ))}
                    </dl>
                    <p>
                        Our server also keeps a log of the requests it gets, with the time and, if you’re signed in, your account ID. Your email and
                        password are never in it.
                    </p>
                </Part>
                <Part title="Delete It All">
                    <p>
                        You don’t need to ask us: go to Settings, then Account, and press Delete Account. We’ll want your password first, so if
                        you’ve forgotten it, reset it before you start.
                    </p>
                    <p>
                        That deletes your name, email, feeds, categories, sign-ins and our record of what you’ve read, and we can’t bring any of it
                        back.
                    </p>
                </Part>
                <Part title="If This Page Changes">
                    <p>
                        We’ll change the date at the top. Our code is public, so you can also see{' '}
                        <a href={HISTORY} className={LINK}>
                            every edit we’ve made to this page
                        </a>
                        .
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
