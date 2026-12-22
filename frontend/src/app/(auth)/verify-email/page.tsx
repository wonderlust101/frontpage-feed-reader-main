import type { Metadata } from 'next';
import { AuthHeading } from '@/features/auth/components/auth-step-frame';
import { VerifyEmailForm } from '@/features/auth/components/verify-email-form';
import { VERIFY_EMAIL_HEADINGS } from '@/features/auth/headings';
import { AuthFrame } from '../_components/auth-frame';
import { AUTH_PANELS } from '../_data/panels';

export const metadata: Metadata = { title: VERIFY_EMAIL_HEADINGS.default.title, robots: { index: false } };

export default function VerifyEmailPage() {
    return (
        <AuthFrame
            panel={AUTH_PANELS.verifyEmail}
            heading={<AuthHeading {...VERIFY_EMAIL_HEADINGS.default} />}
            aside={{ prompt: 'Already confirmed?', label: 'Sign in', href: '/sign-in' }}
        >
            <VerifyEmailForm />
        </AuthFrame>
    );
}
