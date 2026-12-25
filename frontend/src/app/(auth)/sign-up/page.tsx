import type { Metadata } from 'next';
import { AuthHeading } from '@/features/auth/components/auth-step-frame';
import { SignUpForm } from '@/features/auth/components/sign-up-form';
import { SIGN_UP_HEADING } from '@/features/auth/headings';
import { AuthFrame } from '../_components/auth-frame';
import { AUTH_PANELS } from '../_data/panels';

export const metadata: Metadata = { title: SIGN_UP_HEADING.title };

export default function SignUpPage() {
    return (
        <AuthFrame
            panel={AUTH_PANELS.signUp}
            heading={<AuthHeading {...SIGN_UP_HEADING} />}
            aside={{ prompt: 'Already have an account?', label: 'Sign In', href: '/sign-in' }}
        >
            <SignUpForm />
        </AuthFrame>
    );
}
