// SettingsNav: the way back names the page and wears its category's dot, the Settings heading leads to the home, and
// the current page is marked.

import { path } from '../../../helpers/navigation';
import { withDom } from '../../../helpers/dom';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'bun:test';
import type { Route } from 'next';
import { SettingsNav } from '../../../../src/components/app-shell/sidebar/settings-nav';
import { readerCategoryHref } from '../../../../src/lib/routes';

withDom();

afterEach(() => {
    path.name = '/user';
});

const PAGES = [{ href: '/user/settings/subscriptions', label: 'Subscriptions', icon: 'feed' }] as const;

function renderNav(back: { href: Route; label: string; color: string | null }) {
    render(<SettingsNav back={back} homeHref="/user/settings" pages={PAGES} />);
}

describe('SettingsNav', () => {
    test('the way back names the page, keeps the whole name as its tooltip and shows its category dot', () => {
        renderNav({ href: readerCategoryHref('photos'), label: 'Photos', color: 'var(--color-field-coral)' });

        const back = screen.getByRole('link', { name: 'Back to Photos' });

        expect(back.getAttribute('href')).toBe('/user/c/photos');
        expect(back.getAttribute('title')).toBe('Back to Photos');
        expect(back.querySelector('.field-dot')?.getAttribute('style')).toContain('var(--color-field-coral)');
    });

    test('All items has no dot', () => {
        renderNav({ href: '/user', label: 'All items', color: null });

        expect(screen.getByRole('link', { name: 'Back to All items' }).querySelector('.field-dot')).toBeNull();
    });

    test('the Settings heading leads to the home and is marked there', () => {
        path.name = '/user/settings';
        renderNav({ href: '/user', label: 'All items', color: null });

        const home = screen.getByRole('link', { name: 'Settings' });

        expect(home.closest('h2')).not.toBeNull();
        expect(home.getAttribute('href')).toBe('/user/settings');
        expect(home.getAttribute('aria-current')).toBe('page');
        expect(screen.getByRole('link', { name: 'Subscriptions' }).getAttribute('aria-current')).toBeNull();
    });

    test('on a section\'s page its row is the current one, the heading isn\'t', () => {
        path.name = '/user/settings/subscriptions';
        renderNav({ href: '/user', label: 'All items', color: null });

        expect(screen.getByRole('link', { name: 'Subscriptions' }).getAttribute('aria-current')).toBe('page');
        expect(screen.getByRole('link', { name: 'Settings' }).getAttribute('aria-current')).toBeNull();
    });
});
