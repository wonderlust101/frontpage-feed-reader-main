'use client';

// After the email is confirmed in a browser that didn't sign up: whoever did may be somebody else, so the server ended
// their session and their password with it.

import type { Route } from 'next';
import { useEffect, useState } from 'react';
import { TextLink } from '@/components/ui/text-link';
import { loadPage } from '@/lib/full-page-load';
import { authClient } from '../auth-client';
import { authRequest, type AuthFailure } from '../auth-request';
import { rememberSignInEmail } from '../email-storage';
import { CHOOSE_PASSWORD_HEADING } from '../headings';
import { useAuthDescriptionId, useAuthHeading } from '../hooks/use-auth-step';
import { NEW_PASSWORD_FIELD_ID, NewPasswordForm } from './new-password-form';

interface ChoosePasswordStepProps {
    email: string;
    token: string;
    doneHref: Route;
}

export function ChoosePasswordStep({ email, token, doneHref }: ChoosePasswordStepProps) {
    const descriptionId = useAuthDescriptionId();
    const [leaving, setLeaving] = useState(false);

    useAuthHeading(CHOOSE_PASSWORD_HEADING);

    // The code box had the focus, and is gone.
    useEffect(() => {
        document.getElementById(NEW_PASSWORD_FIELD_ID)?.focus();
    }, []);

    async function save(password: string): Promise<AuthFailure | null> {
        const saved = await authRequest((fetchOptions) => authClient.resetPassword({ newPassword: password, token }, fetchOptions));

        if (saved.failure)
            return saved.failure;

        // Saving ended every session, this browser's too.
        const { failure } = await authRequest((fetchOptions) => authClient.signIn.email({ email, password }, fetchOptions));

        if (failure)
            rememberSignInEmail(email);

        setLeaving(true);
        loadPage(failure ? '/sign-in?reset=1' : doneHref);

        return null;
    }

    return (
        <NewPasswordForm
            label="Password"
            submitLabel="Save and Start Reading"
            errorLead="Couldn’t save your password."
            errorAction={
                <TextLink href="/forgot-password" standalone className="text-ui" onClick={() => rememberSignInEmail(email)}>
                    Get a Reset Link
                </TextLink>
            }
            describedBy={descriptionId}
            leaving={leaving}
            onSave={save}
        />
    );
}
