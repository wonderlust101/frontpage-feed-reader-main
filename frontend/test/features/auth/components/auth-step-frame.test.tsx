// AuthHeading owns the tab title of a form's step: while a step heading shows, the tab says it too, and the page's
// title comes back when the step ends.

import { withDom } from '../../../helpers/dom';
import { render } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'bun:test';
import { AuthHeading, AuthStepProvider } from '../../../../src/features/auth/components/auth-step-frame';
import { FORGOT_PASSWORD_HEADINGS, type Heading } from '../../../../src/features/auth/headings';
import { useAuthHeading } from '../../../../src/features/auth/hooks/use-auth-step';

withDom();

const PAGE_TITLE = 'Forgot your password? · Frontpage';

function StepForm({ step }: { step: Heading | null }) {
    useAuthHeading(step);

    return null;
}

function Frame({ step }: { step: Heading | null }) {
    return (
        <AuthStepProvider>
            <AuthHeading {...FORGOT_PASSWORD_HEADINGS.default} />
            <StepForm step={step} />
        </AuthStepProvider>
    );
}

beforeEach(() => {
    document.title = PAGE_TITLE;
});

describe('AuthHeading', () => {
    test('a step heading sets the tab title', () => {
        const view = render(<Frame step={FORGOT_PASSWORD_HEADINGS.sent} />);

        expect(view.getByRole('heading', { level: 1 }).textContent).toBe('Check Your Inbox');
        expect(document.title).toBe('Check Your Inbox · Frontpage');
    });

    test('ending the step brings the page title back', () => {
        const view = render(<Frame step={FORGOT_PASSWORD_HEADINGS.sent} />);

        expect(document.title).toBe('Check Your Inbox · Frontpage');

        view.rerender(<Frame step={null} />);

        expect(view.getByRole('heading', { level: 1 }).textContent).toBe('Forgot Your Password?');
        expect(document.title).toBe(PAGE_TITLE);
    });

    test('without a step, the tab title is untouched', () => {
        document.title = 'X';

        render(<Frame step={null} />);

        expect(document.title).toBe('X');
    });
});
