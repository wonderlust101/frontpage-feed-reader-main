// The end of the page: the last word on one side, and the ways in as two big buttons on the other.

import Link from 'next/link';
import { Stickers, type Sticker } from '@/components/brand/stickers';
import { Icon } from '@/components/ui/icon';
import { READER_HOME } from '@/lib/routes';
import { REAL_FEEDS } from '../_data/real-feeds';
import { OpeningLabel } from './opening-label';
import { SeenOnce } from './seen-once';
import { SessionSwap } from './session-swap';

const CAUGHT_UP: Sticker[] = [
    { shape: 'pill', field: 'var(--color-field-leaf)', icon: 'mark-read', label: 'All caught up', size: 'min(1.6rem, 8.4cqi)', x: '0', y: '0', tilt: -4, drift: ['0', '0'] },
];

export function Closing() {
    return (
        <section className="landing-closing" aria-labelledby="closing-title">
            <div className="landing-gutter landing-last-word">
                <SeenOnce className="landing-caught-up">
                    <Stickers stickers={CAUGHT_UP} className="stickers-pile stickers-arrive" />
                </SeenOnce>
                <h2 id="closing-title" className="landing-closing-title">
                    Enough About Us. <br />
                    Go Read Something.
                </h2>
            </div>
            <SessionSwap
                className="landing-doors"
                signedOut={
                    <>
                        <Door href={READER_HOME} name="Try It Now" line={`We’ve already added ${REAL_FEEDS} real feeds, so there’s plenty to read. You don’t need an account.`} />
                        {/* Only Try It Now is fetched ahead: it is what most people press, and a phone pays for each. */}
                        <Door href="/sign-up" prefetch={false} name="Create an Account" line="Add the sites you like, and we’ll remember what you’ve read on every device." />
                    </>
                }
                // Not fetched ahead, for the reason in reader-link.tsx.
                signedIn={<Door href={READER_HOME} prefetch={false} name="Open Your Front Page" line="Everything you follow is right where you left it." />}
            />
        </section>
    );
}

interface DoorProps {
    href: typeof READER_HOME | '/sign-up';
    prefetch?: false;
    name: string;
    line: string;
}

function Door({ href, prefetch, name, line }: DoorProps) {
    return (
        <Link href={href} prefetch={prefetch} className="landing-door">
            {/* What rises and sinks; the link around it stays put, so its edge never slips away from under the mouse. */}
            <span className="landing-door-face">
                <span>
                    <strong>
                        <OpeningLabel>{name}</OpeningLabel>
                    </strong>{' '}
                    <small>{line}</small>
                </span>
                <Icon name="forward" />
            </span>
        </Link>
    );
}
