'use client';

// The token is removed from the address bar once read, so it doesn't linger in history. Success signs every session
// out, so the reader goes to sign-in with their email filled in.

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { TextLink } from '@/components/ui/text-link';
import { authClient } from '../auth-client';
import { authRequest, type AuthFailure } from '../auth-request';
import { RESET_PASSWORD_HEADINGS } from '../headings';
import { useAuthHeading } from '../hooks/use-auth-step';
import { NewPasswordForm } from './new-password-form';

interface ResetPasswordFormProps {
    token: string;
}

export function ResetPasswordForm({ token }: ResetPasswordFormProps) {
    const router = useRouter();
    const [linkExpired, setLinkExpired] = useState(false);

    useAuthHeading(linkExpired ? RESET_PASSWORD_HEADINGS.expired : null);

    useEffect(() => {
        window.history.replaceState(null, '', '/reset-password');
    }, []);

    async function save(password: string): Promise<AuthFailure | null> {
        const { failure } = await authRequest((fetchOptions) => authClient.resetPassword({ newPassword: password, token }, fetchOptions));

        setLinkExpired(failure?.code === 'INVALID_TOKEN');

        if (!failure)
            router.replace('/sign-in?reset=1');

        return failure;
    }

    return (
        <NewPasswordForm
            label="New password"
            submitLabel="Save New Password"
            errorLead="Couldn’t change your password."
            errorAction={linkExpired && (
                <TextLink href="/forgot-password" standalone className="text-ui">
                    Get a New Link
                </TextLink>
            )}
            onSave={save}
        />
    );
}
