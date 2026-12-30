// Settings' home: the reader's sticker sheet beside the section tiles from xl, a band above them from lg, stacked on phones.
// The sheet's reader and the Account tile's line read the session inside their own <Suspense>, so neither is prerendered.

import { Suspense } from 'react';
import { requireUser } from '@/features/auth/require-user';
import { SETTINGS_HOME } from '@/lib/routes';
import { SETTINGS_SECTIONS } from '../_lib/settings-sections';
import { AccountStatus } from './_components/account-status';
import { CtrlKHint } from './_components/ctrl-k-hint';
import { IdentitySheet, SheetIdentityFallback } from './_components/identity-sheet';
import { ReaderIdentity } from './_components/reader-identity';
import { SectionTiles } from './_components/section-tiles';
import './_components/identity-sheet.css';

export default function SettingsHome() {
    return (
        <div className="mx-auto flex w-full max-w-page flex-col px-gutter py-10">
            <h1 tabIndex={-1} className="type-headline">
                Settings
            </h1>
            <div className="mt-5 grid gap-6 lg:mt-7 lg:max-w-3xl lg:gap-8 xl:max-w-none xl:grid-cols-[20rem_minmax(0,1fr)] xl:items-start">
                <IdentitySheet>
                    <Suspense fallback={<SheetIdentityFallback />}>
                        <SheetIdentity />
                    </Suspense>
                </IdentitySheet>
                <div className="min-w-0">
                    <SectionTiles sections={SETTINGS_SECTIONS} accountStatus={<Suspense><EmailStatus /></Suspense>} />
                    <CtrlKHint />
                </div>
            </div>
        </div>
    );
}

async function SheetIdentity() {
    const user = await requireUser(SETTINGS_HOME);

    return <ReaderIdentity user={user} />;
}

async function EmailStatus() {
    const user = await requireUser(SETTINGS_HOME);

    return <AccountStatus user={user} />;
}
