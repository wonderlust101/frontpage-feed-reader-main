// The ways in at the end of the bar: Sign In and Try It Now, or a reader's own page.

import { buttonClassName } from '@/components/ui/button';
import { ReaderLink } from './reader-link';
import { SessionSwap } from './session-swap';
import { SignInLink } from './sign-in-link';
import { TryItNowLink } from './try-it-now-link';

export function BarWays() {
    return (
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
    );
}
