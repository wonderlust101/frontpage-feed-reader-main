// The auth error page titles the tab "This Page Didn’t Show Up"; when Try again brings the page back (the boundary
// unmounts), the page's own title returns.

import { withDom } from '../../helpers/dom';
import { render } from '@testing-library/react';
import { afterAll, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import '../../helpers/navigation';

const { default: AuthError } = await import('../../../src/app/(auth)/error');

withDom();

const logged = spyOn(console, 'error').mockImplementation(() => {});

// Every file shares the console.
afterAll(() => logged.mockRestore());

beforeEach(() => {
    document.title = 'Sign in · Frontpage';
});

describe('auth error page', () => {
    test('titles the tab while it shows, and gives the page its title back once it unmounts', () => {
        const view = render(<AuthError error={new Error('boom')} retry={() => {}} />);

        expect(view.getByRole('heading', { level: 1 }).textContent).toBe('This Page Didn’t Show Up');
        expect(document.title).toBe('This Page Didn’t Show Up · Frontpage');

        expect(view.getByRole('link', { name: 'Back to the Home Page' }).getAttribute('href')).toBe('/');

        view.unmount();

        expect(document.title).toBe('Sign in · Frontpage');
    });
});
