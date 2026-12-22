// In the (auth) group because it uses the auth frame; its ways back go to Settings, where the account lives. requireUser
// reads the request, so it sits in <Suspense>.

import type { Metadata } from 'next';
import { Suspense } from 'react';
import { FormSkeleton } from '@/components/ui/form-skeleton';
import { AuthHeading } from '@/features/auth/components/auth-step-frame';
import { ChangePasswordForm } from '@/features/auth/components/change-password-form';
import { CHANGE_PASSWORD_HEADINGS } from '@/features/auth/headings';
import { requireUser } from '@/features/auth/require-user';
import { SETTINGS_HOME } from '@/lib/routes';
import { AuthFrame } from '../../_components/auth-frame';
import { AUTH_PANELS } from '../../_data/panels';

export const metadata: Metadata = { title: CHANGE_PASSWORD_HEADINGS.default.title, robots: { index: false } };

export default function ChangePasswordPage() {
    return (
        <AuthFrame
            panel={AUTH_PANELS.changePassword}
            heading={<AuthHeading {...CHANGE_PASSWORD_HEADINGS.default} />}
            aside={{ label: 'Back to Settings', href: SETTINGS_HOME }}
        >
            <Suspense fallback={<FormSkeleton fields={2} />}>
                <SignedInChangePasswordForm />
            </Suspense>
        </AuthFrame>
    );
}

async function SignedInChangePasswordForm() {
    await requireUser('/account/password');

    return <ChangePasswordForm />;
}
