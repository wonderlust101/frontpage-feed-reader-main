// The heading and panel read the URL behind their own <Suspense>, so the frame stays in the static shell.
// `?from=changed` is the "password changed" email's "Wasn't you?" link.

import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AuthHeading, AuthPanelText } from '@/features/auth/components/auth-step-frame';
import { ForgotPasswordForm } from '@/features/auth/components/forgot-password-form';
import { FORGOT_PASSWORD_HEADINGS } from '@/features/auth/headings';
import { AuthFrame } from '../_components/auth-frame';
import { AUTH_PANELS } from '../_data/panels';

type ForgotPageProps = Pick<PageProps<'/forgot-password'>, 'searchParams'>;

export async function generateMetadata({ searchParams }: ForgotPageProps): Promise<Metadata> {
    return { title: ((await fromChangedEmail(searchParams)) ? FORGOT_PASSWORD_HEADINGS.secure : FORGOT_PASSWORD_HEADINGS.default).title };
}

export default function ForgotPasswordPage({ searchParams }: PageProps<'/forgot-password'>) {
    return (
        <AuthFrame
            panel={AUTH_PANELS.forgotPassword}
            panelText={
                <Suspense fallback={<AuthPanelText {...AUTH_PANELS.forgotPassword} />}>
                    <ForgotPanelText searchParams={searchParams} />
                </Suspense>
            }
            heading={
                <Suspense fallback={<AuthHeading {...FORGOT_PASSWORD_HEADINGS.default} />}>
                    <ForgotHeading searchParams={searchParams} />
                </Suspense>
            }
            aside={{ prompt: 'Remembered it?', label: 'Sign in', href: '/sign-in' }}
        >
            <ForgotPasswordForm />
        </AuthFrame>
    );
}

async function fromChangedEmail(searchParams: ForgotPageProps['searchParams']): Promise<boolean> {
    return (await searchParams).from === 'changed';
}

async function ForgotPanelText({ searchParams }: ForgotPageProps) {
    return <AuthPanelText {...((await fromChangedEmail(searchParams)) ? FORGOT_PASSWORD_HEADINGS.secure.panel : AUTH_PANELS.forgotPassword)} />;
}

async function ForgotHeading({ searchParams }: ForgotPageProps) {
    return <AuthHeading {...((await fromChangedEmail(searchParams)) ? FORGOT_PASSWORD_HEADINGS.secure : FORGOT_PASSWORD_HEADINGS.default)} />;
}
