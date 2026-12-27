// Over the picture of a feed being added, so clicking its buttons does something: that takes an account. For a mouse alone
// (landing.css): the big buttons right below are the way for everyone else. A signed-in reader has nothing to make.

import Link from 'next/link';
import { OpeningLabel } from './opening-label';
import { SessionSwap } from './session-swap';

export function AccountPictureLink() {
    return (
        <SessionSwap
            className="landing-picture-link"
            signedOut={
                <Link href="/sign-up" prefetch={false} tabIndex={-1} aria-hidden="true">
                    <span>
                        <OpeningLabel>Create an Account</OpeningLabel>
                    </span>
                </Link>
            }
            signedIn={null}
        />
    );
}
