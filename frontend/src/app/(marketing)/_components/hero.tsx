// The top of the page, laid out as a newspaper's: the name, a line with today's date, then the promise and the ways in.

import Link from 'next/link';
import { LogoMark } from '@/components/brand/logo';
import { buttonClassName } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { OpeningLabel } from './opening-label';
import { ReaderLink } from './reader-link';
import { SessionSwap } from './session-swap';
import { Today } from './today';
import { TryItNowLink } from './try-it-now-link';

export function Hero() {
    return (
        <section className="landing-gutter landing-hero" aria-labelledby="hero-title">
            <p className="landing-name">
                <Link href="/" aria-label="Frontpage, home">
                    <LogoMark />
                    <span>Frontpage</span>
                </Link>
            </p>
            <p className="landing-dateline">
                <span>Your Blogs, Newsletters and News Sites</span>
                <span>
                    <Today format="long" />
                </span>
            </p>
            <div className="landing-pitch">
                <h1 id="hero-title" className="landing-headline">
                    All the News You Asked For.
                </h1>
                <p className="landing-intro">
                    Frontpage is a feed reader that gets your favorite blogs, newsletters and news sites to move in together. Sort them into
                    color-coded categories, spot what&rsquo;s new at a glance, and read without the clutter. Your forty open tabs can take the day off.
                </p>
                <SessionSwap
                    className="landing-ways-in"
                    signedOut={
                        <div className="landing-buttons">
                            <TryItNowLink className={buttonClassName('primary', '', 'large')}>
                                <Icon name="forward" className="landing-go" />
                            </TryItNowLink>
                            <Link href="/sign-up" prefetch={false} className={buttonClassName('secondary', '', 'large')}>
                                <OpeningLabel>Create an Account</OpeningLabel>
                            </Link>
                        </div>
                    }
                    signedIn={
                        <div className="landing-buttons">
                            <ReaderLink label="Open Your Front Page" className={buttonClassName('primary', '', 'large')}>
                                <Icon name="forward" className="landing-go" />
                            </ReaderLink>
                        </div>
                    }
                />
                <SessionSwap
                    className="justify-items-center"
                    signedOut={
                        <p className="landing-account-line">
                            No sign-up needed to look around. With an account you can add your own feeds, and it remembers what you&rsquo;ve read
                            on every device.
                        </p>
                    }
                    signedIn={<p className="landing-account-line">You&rsquo;re already signed in, so go on through and pick up where you left off.</p>}
                />
            </div>
        </section>
    );
}
