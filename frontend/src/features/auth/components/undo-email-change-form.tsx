'use client';

// "Wasn't you?": from the email to an account's old address. Opening the page changes nothing, as some inboxes open links on
// their own; the button does. The token stays in the #fragment, which browsers never send to a server.

import type { EmailUndoRequest, EmailUndoResponse } from '@frontpage/shared';
import { useState, useSyncExternalStore, type SubmitEvent } from 'react';
import Link from 'next/link';
import { buttonClassName } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { SubmitButton } from '@/components/ui/submit-button';
import { apiRequest } from '@/lib/api/browser';
import { failureMessage } from '@/lib/failure-message';
import { subscribeToNothing } from '@/lib/hooks/use-is-hydrated';
import { READER_HOME } from '@/lib/routes';
import { UNDO_EMAIL_HEADINGS } from '../headings';
import { NO_FRAME_LINKS, useAuthFrameLinks, useAuthHeading } from '../hooks/use-auth-step';
import { ChoosePasswordStep } from './choose-password-step';

const MESSAGES = {
    old_email_started: 'There’s a newer account with that email that was never confirmed. Taking yours back deletes that one, and any feeds in it.',
    old_email_taken: 'You’ve started another account with that email since. Sign in to it, delete it in Settings, then open this link again.',
    rate_limited: 'That’s a lot of tries. Wait a few minutes, then try again.',
};

export function UndoEmailChangeForm() {
    // '' when the address has none; null until the page can look.
    const token = useSyncExternalStore(subscribeToNothing, readToken, () => null);
    const [isPending, setIsPending] = useState(false);
    const [problem, setProblem] = useState<{ code?: string; message: string; attempt: number } | null>(null);
    const [isDead, setIsDead] = useState(false);
    const [account, setAccount] = useState<EmailUndoResponse | null>(null);
    const isLinkGone = isDead || token === '';
    // Said, and the button now says so too: the next press is the answer.
    const deletesNewAccount = problem?.code === 'old_email_started';

    useAuthHeading(!account && isLinkGone ? UNDO_EMAIL_HEADINGS.expired : null);
    useAuthFrameLinks(account ? NO_FRAME_LINKS : null);

    async function takeBack(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        setIsPending(true);

        // Without the cookie: whoever is signed in here has nothing to do with it.
        const body: EmailUndoRequest = { token: token ?? '', deletesNewAccount };
        const { data, failure } = await apiRequest<EmailUndoResponse>('POST', '/api/email-undo', body, undefined, { credentials: 'omit' });

        setIsPending(false);

        if (data) {
            setAccount(data);
        } else if (failure.code === 'undo_link_invalid') {
            setIsDead(true);
        } else {
            setProblem((last) => ({ code: failure.code, message: failureMessage(failure, MESSAGES), attempt: (last?.attempt ?? 0) + 1 }));
        }
    }

    if (account)
        return <ChoosePasswordStep email={account.email} token={account.passwordToken} heading={UNDO_EMAIL_HEADINGS.choose} doneHref={READER_HOME} />;

    if (isLinkGone)
        return (
            <Link href="/forgot-password" className={buttonClassName('primary', 'w-full justify-center')}>
                Reset Your Password
            </Link>
        );

    return (
        <form noValidate method="post" onSubmit={takeBack} className="flex flex-col gap-6">
            {problem && <FormAlert lead={deletesNewAccount ? 'One thing first.' : 'Couldn’t take your account back.'} message={problem.message} attempt={problem.attempt} />}
            <SubmitButton pending={isPending} pendingLabel="Taking It Back…">
                {deletesNewAccount ? 'Delete It and Take Mine Back' : 'Take My Account Back'}
            </SubmitButton>
        </form>
    );
}

function readToken(): string {
    return new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '';
}
