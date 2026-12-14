// Settings' home: whose settings these are, then a tile per section. The signed-in line reads the session inside its own
// <Suspense>, so no reader's name or email is ever part of a prerendered page.

import { Suspense } from 'react';
import { requireUser } from '@/features/auth/require-user';
import { SETTINGS_HOME } from '@/lib/routes';
import { SETTINGS_SECTIONS } from '../_lib/settings-sections';
import { SectionTiles } from './_components/section-tiles';

const SIGNED_IN_LINE = 'mt-2 text-ui text-muted [overflow-wrap:anywhere]';

export default function SettingsHome() {
    return (
        <div className="mx-auto flex w-full max-w-page flex-col px-gutter py-10">
            <h1 tabIndex={-1} className="type-headline">
                Settings
            </h1>
            {/* One line held while the session is read, so the tiles never move down when it arrives. */}
            <Suspense fallback={<p aria-hidden="true" className={SIGNED_IN_LINE}>&nbsp;</p>}>
                <SignedInAs />
            </Suspense>
            <SectionTiles sections={SETTINGS_SECTIONS} />
        </div>
    );
}

async function SignedInAs() {
    const user = await requireUser(SETTINGS_HOME);

    return (
        <p className={SIGNED_IN_LINE}>
            Signed in as <strong className="font-semibold text-ink">{user.name}</strong> · {user.email}
            {!user.emailVerified && ' · Email not verified yet'}
        </p>
    );
}
