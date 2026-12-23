// The signed-in swap's stack: both versions keep their room, and only the one that applies can be seen or reached.

import { withDom } from '../../../helpers/dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { SwapStack } from '../../../../src/app/(marketing)/_components/session-swap';

withDom();

function renderStack(isSignedIn: boolean) {
    render(<SwapStack isSignedIn={isSignedIn} signedOut={<a href="/sign-in">Sign in</a>} signedIn={<a href="#your-page">Your page</a>} />);

    return { signIn: screen.getByText('Sign in').parentElement!, yourPage: screen.getByText('Your page').parentElement! };
}

describe('SwapStack', () => {
    test('signed out, keeps both versions and hides and disables the signed-in one', () => {
        const { signIn, yourPage } = renderStack(false);

        expect(signIn.className).not.toContain('invisible');
        expect(signIn.inert).toBe(false);
        expect(yourPage.className).toContain('invisible');
        expect(yourPage.inert).toBe(true);
    });

    test('signed in, hides and disables the signed-out version instead', () => {
        const { signIn, yourPage } = renderStack(true);

        expect(signIn.className).toContain('invisible');
        expect(signIn.inert).toBe(true);
        expect(yourPage.className).not.toContain('invisible');
        expect(yourPage.inert).toBe(false);
    });
});
