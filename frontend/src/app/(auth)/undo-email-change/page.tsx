import type { Metadata } from 'next';
import { AuthHeading, AuthPanelText } from '@/features/auth/components/auth-step-frame';
import { UndoEmailChangeForm } from '@/features/auth/components/undo-email-change-form';
import { UNDO_EMAIL_HEADINGS } from '@/features/auth/headings';
import { AuthFrame } from '../_components/auth-frame';
import { AUTH_PANELS } from '../_data/panels';

export const metadata: Metadata = { title: UNDO_EMAIL_HEADINGS.default.title, robots: { index: false } };

export default function UndoEmailChangePage() {
    return (
        <AuthFrame
            panel={AUTH_PANELS.resetPassword}
            panelText={<AuthPanelText {...UNDO_EMAIL_HEADINGS.default.panel} />}
            heading={<AuthHeading {...UNDO_EMAIL_HEADINGS.default} />}
            aside={{ prompt: 'Was it you?', label: 'Sign In', href: '/sign-in' }}
        >
            <UndoEmailChangeForm />
        </AuthFrame>
    );
}
