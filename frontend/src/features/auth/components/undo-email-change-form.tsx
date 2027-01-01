'use client';

// "Wasn't you?": from the email to an account's old address. Opening the page changes nothing, as some inboxes open links on
// their own; the button does. The token comes in the #fragment, which browsers never send to a server.

import type { EmailUndoRequest, EmailUndoResponse } from '@frontpage/shared';
import { useEffect, useState, type SubmitEvent } from 'react';
import Link from 'next/link';
import { buttonClassName } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { SubmitButton } from '@/components/ui/submit-button';
import { apiRequest } from '@/lib/api/browser';
import { failureMessage } from '@/lib/failure-message';
import { READER_HOME } from '@/lib/routes';
import { UNDO_EMAIL_HEADINGS, type Heading } from '../headings';
import { NO_FRAME_LINKS, useAuthFrameLinks, useAuthHeading } from '../hooks/use-auth-step';
import { ChoosePasswordStep } from './choose-password-step';

const MESSAGES = {
    old_email_started: 'There’s a newer account with that email that was never confirmed. Taking yours back deletes that one, and any feeds in it.',
    old_email_taken: 'You’ve started another account with that email since. Sign in to it, delete it in Settings, then open this link again.',
    rate_limited: 'That’s a lot of tries. Wait a few minutes, then try again.',
};

export function UndoEmailChangeForm() {
    // '' when the address had none; null until the page can look.
    const [token, setToken] = useState<string | null>(null);
    const [deadToken, setDeadToken] = useState<string | null>(null);
    const [isPending, setIsPending] = useState(false);
    const [problem, setProblem] = useState<{ code?: string; message: string; attempt: number } | null>(null);
    const [account, setAccount] = useState<EmailUndoResponse | null>(null);
    const isDead = token !== null && token === deadToken;
    // Said, and the button now says so too: the next press is the answer.
    const deletesNewAccount = problem?.code === 'old_email_started';

    let heading: Heading | null = null;

    if (token === '')
        heading = UNDO_EMAIL_HEADINGS.reloaded;
    else if (isDead)
        heading = UNDO_EMAIL_HEADINGS.expired;

    useAuthHeading(account ? null : heading);
    useAuthFrameLinks(account ? NO_FRAME_LINKS : null);

    useEffect(() => {
        function takeToken() {
            const linked = new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '';

            // React runs this twice in development: the second time the address is clean already.
            setToken((last) => linked || (last ?? ''));

            // It works for days, and the history of a shared computer would hand it to the next person.
            if (linked) {
                setProblem(null);
                window.history.replaceState(null, '', window.location.pathname);
            }
        }

        takeToken();
        // The email's link, opened again in this tab, changes only the #fragment, and the browser loads nothing.
        window.addEventListener('hashchange', takeToken);

        return () => window.removeEventListener('hashchange', takeToken);
    }, []);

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
            setDeadToken(token);
        } else {
            setProblem((last) => ({ code: failure.code, message: failureMessage(failure, MESSAGES), attempt: (last?.attempt ?? 0) + 1 }));
        }
    }

    if (account)
        return <ChoosePasswordStep email={account.email} token={account.passwordToken} heading={UNDO_EMAIL_HEADINGS.choose} doneHref={READER_HOME} />;

    // The button's place stays: the page is drawn with it until it can look, and the words would jump.
    if (token === '')
        return <div aria-hidden className={buttonClassName('primary', 'invisible w-full')}>&nbsp;</div>;

    if (isDead)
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
