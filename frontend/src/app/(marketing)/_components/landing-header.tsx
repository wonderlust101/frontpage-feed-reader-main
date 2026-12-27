// The page's header: at the top, the way back in for a reader (the big name below it is the logo). Further down, a bar
// with the logo and the ways in.

import { Logo } from '@/components/brand/logo';
import { TEXT_LINK } from '../_lib/text-link';
import { BarWays } from './bar-ways';
import { ReaderLink } from './reader-link';
import { SessionSwap } from './session-swap';
import { SignInLink } from './sign-in-link';
import { StickyBar } from './sticky-bar';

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
                <BarWays />
            </StickyBar>
        </header>
    );
}
