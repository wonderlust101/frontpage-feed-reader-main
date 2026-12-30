// Settings › Account: one row per fact about the reader's account. The head prerenders; the rows read the session inside
// their own <Suspense>, so no name or email is ever prerendered.

import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { Suspense } from 'react';
import { Icon } from '@/components/ui/icon';
import { EMAIL_CHANGE_COOKIE } from '@/features/auth/email-storage';
import { requireUser } from '@/features/auth/require-user';
import { ACCOUNT_PAGE } from '@/lib/routes';
import { AccountLedger } from './_components/account-ledger';
import { AccountSkeleton } from './_components/account-skeleton';
import './_components/account.css';
import './_components/delete-account.css';

export const metadata: Metadata = { title: 'Account' };

export default function AccountPage() {
    return (
        <div className="mx-auto flex w-full max-w-page flex-col px-gutter py-10">
            <header className="@container">
                <div className="flex items-start gap-3.5">
                    <span aria-hidden="true" className="mt-1 grid size-10 flex-none place-items-center rounded-control border-[1.5px] border-control-edge bg-ground-2 text-ink shadow-slab @max-[18em]:hidden">
                        <Icon name="account" />
                    </span>
                    <div className="min-w-0">
                        <h1 tabIndex={-1} className="type-headline leading-none font-extrabold tracking-[-0.03em]">
                            Account
                        </h1>
                        <p className="mt-2 max-w-[40em] text-ui text-ink-2">Your name, email and password, and where you’re signed in.</p>
                    </div>
                </div>
            </header>
            <Suspense fallback={<AccountSkeleton />}>
                <SignedIn />
            </Suspense>
        </div>
    );
}

async function SignedIn() {
    const user = await requireUser(ACCOUNT_PAGE);

    return <AccountLedger user={user} isCodeWaiting={(await cookies()).get(EMAIL_CHANGE_COOKIE)?.value === user.id} />;
}
