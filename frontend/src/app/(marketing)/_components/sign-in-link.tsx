import Link from 'next/link';
import { TEXT_LINK } from '../_lib/text-link';
import { OpeningLabel } from './opening-label';

export function SignInLink() {
    return (
        <Link href="/sign-in" prefetch={false} className={TEXT_LINK}>
            <OpeningLabel isText>Sign In</OpeningLabel>
        </Link>
    );
}
