// The page's header: at the top, the way back in for a reader (the big name below it is the logo). Further down, a bar
// with the logo and the ways in.

import Link from 'next/link';
import { Logo } from '@/components/brand/logo';
import { buttonClassName } from '@/components/ui/button';
import { TEXT_LINK } from '../_lib/text-link';
import { OpeningLabel } from './opening-label';
import { ReaderLink } from './reader-link';
import { SessionSwap } from './session-swap';
import { StickyBar } from './sticky-bar';
import { TryItNowLink } from './try-it-now-link';

export function LandingHeader() {
    return (
        <header>
            <div className="landing-gutter landing-bar">
                <SessionSwap className="justify-items-end" signedOut={<SignInLink />} signedIn={<ReaderLink label="Your Front Page" isText className={TEXT_LINK} />} />
            </div>
            <StickyBar>
                {/* Not a Link to this same page, which scrolls nowhere, and not #top, which leaves the keyboard down here. */}
                <a href="#content" className="landing-home" aria-label="Frontpage, back to the top">
                    <Logo size="md" />
                </a>
                <SessionSwap
                    className="justify-items-end items-center"
                    signedOut={
                        <span className="landing-sticky-ways">
                            <span className="landing-sticky-sign-in">
                                <SignInLink />
                            </span>
                            <TryItNowLink className={buttonClassName('primary')} />
                        </span>
                    }
                    signedIn={<ReaderLink label="Your Front Page" className={buttonClassName('primary')} />}
                />
            </StickyBar>
        </header>
    );
}

function SignInLink() {
    return (
        <Link href="/sign-in" prefetch={false} className={TEXT_LINK}>
            <OpeningLabel isText>Sign In</OpeningLabel>
        </Link>
    );
}
