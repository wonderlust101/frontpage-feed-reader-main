// The page's header: the way back in for a reader. The name below it is the logo here, so it has none of its own.

import Link from 'next/link';
import { TEXT_LINK } from '../_lib/text-link';
import { ReaderLink } from './reader-link';
import { SessionSwap } from './session-swap';

export function LandingHeader() {
    return (
        <header className="landing-gutter landing-bar">
            <SessionSwap
                className="justify-items-end"
                signedOut={
                    <Link href="/sign-in" className={TEXT_LINK}>
                        Sign In
                    </Link>
                }
                signedIn={<ReaderLink className={TEXT_LINK}>Your Front Page</ReaderLink>}
            />
        </header>
    );
}
