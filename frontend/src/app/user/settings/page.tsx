// Settings' home: whose settings these are and the account's own actions, then a tile per section. The signed-in lines
// read the session inside their own <Suspense>, so no reader's name or email is ever part of a prerendered page.

import { Suspense } from 'react';
import { Icon } from '@/components/ui/icon';
import { TextLink } from '@/components/ui/text-link';
import { SignOutButton } from '@/features/auth/components/sign-out-button';
import { requireUser } from '@/features/auth/require-user';
import { SETTINGS_HOME } from '@/lib/routes';
import { SETTINGS_SECTIONS } from '../_lib/settings-sections';
import { SectionTiles } from './_components/section-tiles';

const SIGNED_IN_LINE = 'mt-2 text-ui text-muted';

// The account's actions: 44px tall, as is the line held for them while the session is read.
const ACCOUNT_LINE = 'mt-1 flex min-h-11 flex-wrap items-center gap-x-6 text-ui';

export default function SettingsHome() {
    return (
        <div className="mx-auto flex w-full max-w-page flex-col px-gutter py-10">
            <h1 tabIndex={-1} className="type-headline">
                Settings
            </h1>
            {/* The signed-in line and the actions held while the session is read, so the tiles never move down when it arrives. */}
            <Suspense
                fallback={
                    <div aria-hidden="true">
                        <p className={SIGNED_IN_LINE}>&nbsp;</p>
                        <div className={ACCOUNT_LINE} />
                    </div>
                }
            >
                <SignedInAs />
            </Suspense>
            <SectionTiles sections={SETTINGS_SECTIONS} />
        </div>
    );
}

async function SignedInAs() {
    const user = await requireUser(SETTINGS_HOME);

    // Each part wraps whole; only an email too long for the line breaks, inside itself.
    return (
        <div>
            <p className={SIGNED_IN_LINE}>
                <span className="whitespace-nowrap">
                    Signed in as <strong className="font-semibold text-ink">{user.name}</strong>
                </span>{' '}
                {/* The "·" goes with the email, so it never ends a line. */}
                <span className="inline-block max-w-full [overflow-wrap:anywhere]">·&nbsp;{user.email}</span>
            </p>
            {/* A status with its fix, on its own line, apart from the account's everyday actions. */}
            {!user.emailVerified && (
                <p className="mt-3 flex flex-wrap items-center gap-x-3 text-meta">
                    <span className="flex items-center gap-1.5 font-semibold text-warning">
                        <Icon name="info" size="inline" />
                        Email not verified yet
                    </span>
                    <span className="text-muted">Confirm it so a password reset can reach you.</span>
                    <TextLink href="/verify-email?from=settings" standalone>
                        Verify email
                    </TextLink>
                </p>
            )}
            <div className={ACCOUNT_LINE}>
                <TextLink href="/account/password" standalone className="whitespace-nowrap">
                    Change password
                </TextLink>
                <SignOutButton />
            </div>
        </div>
    );
}
