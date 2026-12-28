// Where the code step leads: to the welcome after a sign-up, back to Settings when it was opened there, and else to the
// front page; the same with the right code as with the link that puts it off.

import { withDom } from '../../../helpers/dom';
import { act, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { use } from 'react';
import { AuthStepProvider } from '../../../../src/features/auth/components/auth-step-frame';
import { FrameLinksContext } from '../../../../src/features/auth/hooks/use-auth-step';
import { authServer, authSession } from '../../../helpers/auth-client';
import { fullLoads, trackNavigations } from '../../../helpers/navigation';

const { VerifyEmailForm } = await import('../../../../src/features/auth/components/verify-email-form');

withDom();

beforeEach(() => {
    trackNavigations();
    authSession.answer = { data: { user: { email: 'sam@example.test' } }, error: null };
    authServer.answer = { data: {}, error: null };
});

afterEach(() => {
    authSession.answer = { data: null, error: null };
    window.history.replaceState(null, '', '/');
});

function SwitchLink() {
    const link = use(FrameLinksContext)?.switchLink;

    return link && <a href={link.href} onClick={link.onClick}>{link.label}</a>;
}

function open(address: string) {
    window.history.replaceState(null, '', `${address}#email=sam@example.test`);

    return render(
        <AuthStepProvider>
            <SwitchLink />
            <VerifyEmailForm />
        </AuthStepProvider>,
    );
}

describe('VerifyEmailForm', () => {
    test.each([
        ['after a sign-up', '/verify-email?from=sign-up', 'Do This Later', '/welcome'],
        ['opened from Settings', '/verify-email?from=settings', 'Back to Account', '/settings/account'],
        ['opened from the code email, or the reminder', '/verify-email', 'Do This Later', '/all'],
    ])('%s, the code and the link lead to the same place', async (_when, address, label, place) => {
        const view = open(address);

        expect((await view.findByRole('link', { name: label })).getAttribute('href')).toBe(place);

        // The whole code at once, as a paste: it is sent by itself.
        await act(async () => void fireEvent.input(view.getByLabelText('Code'), { target: { value: '123456' } }));

        await waitFor(() => expect(fullLoads).toEqual([place]));
    });

    // Next may hold a page it fetched ahead while the reader was a guest, shell and all.
    test('Do This Later leaves with a full page load', async () => {
        const view = open('/verify-email?from=sign-up');
        const link = await view.findByRole('link', { name: 'Do This Later' });

        expect(fireEvent.click(link)).toBe(false);
        expect(fullLoads).toEqual(['/welcome']);
    });

    test('a press that opens a new tab is left to the browser', async () => {
        const view = open('/verify-email?from=sign-up');

        expect(fireEvent.click(await view.findByRole('link', { name: 'Do This Later' }), { ctrlKey: true })).toBe(true);
        expect(fullLoads).toEqual([]);
    });
});
