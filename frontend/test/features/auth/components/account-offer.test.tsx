// AccountOffer: its heading names the section, the three lines, Create an account and Sign in back to this page.

import { path } from '../../../helpers/navigation';
import { withDom } from '../../../helpers/dom';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'bun:test';
import { AccountOffer } from '../../../../src/features/auth/components/account-offer';

withDom();

afterEach(() => {
    path.name = '/all';
});

describe('AccountOffer', () => {
    test('a section named by its heading, with the three lines', () => {
        render(<AccountOffer />);

        const section = screen.getByRole('region', { name: 'With an account' });

        expect(section.getAttribute('aria-labelledby')).toBe(screen.getByRole('heading', { level: 2, name: 'With an account' }).id);
        expect(screen.getAllByRole('listitem').map((line) => line.textContent)).toEqual([
            'Follow any site with RSS',
            'Sort feeds into your own categories',
            'Keep read marks and layouts on every device',
        ]);
    });

    test('Create an account goes to sign-up, and Sign in comes back to this page', () => {
        path.name = '/category/world-news/1c7a2d0f-4b5e-4d3c-8a2f-8e9b6c7d5f32';
        render(<AccountOffer />);

        expect(screen.getByRole('link', { name: 'Create an account' }).getAttribute('href')).toBe('/sign-up');
        expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toBe(`/sign-in?next=${encodeURIComponent(path.name)}`);
    });

    // The header's Create account stays the page's one Lemon primary.
    test('offers links, not buttons', () => {
        render(<AccountOffer />);

        expect(screen.queryAllByRole('button')).toHaveLength(0);
    });
});
