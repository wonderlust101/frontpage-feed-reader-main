'use client';

// For an account whose password the server took away with every session: its email was confirmed in a browser that didn't
// sign up, or its owner took it back from somebody else (`heading` then says so).

import type { Route } from 'next';
import { useEffect, useState } from 'react';
import { TextLink } from '@/components/ui/text-link';
import { loadPage } from '@/lib/full-page-load';
import { authClient } from '../auth-client';
import { authRequest, type AuthFailure } from '../auth-request';
import { rememberSignInEmail } from '../email-storage';
import { CHOOSE_PASSWORD_HEADING, type Heading } from '../headings';
import { useAuthDescriptionId, useAuthHeading } from '../hooks/use-auth-step';
import { NEW_PASSWORD_FIELD_ID, NewPasswordForm } from './new-password-form';

interface ChoosePasswordStepProps {
    email: string;
    token: string;
    doneHref: Route;
    // A module constant, as useAuthHeading asks.
    heading?: Heading;
}

export function ChoosePasswordStep({ email, token, doneHref, heading = CHOOSE_PASSWORD_HEADING }: ChoosePasswordStepProps) {
    const descriptionId = useAuthDescriptionId();
    const [leaving, setLeaving] = useState(false);

    useAuthHeading(heading);

    // What had the focus is gone.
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
