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
    path.name = '/all';
});

const PAGES = [{ href: '/settings/subscriptions', label: 'Subscriptions', icon: 'feed' }] as const;

function renderNav(back: { href: Route; label: string; color: string | null }) {
    render(<SettingsNav back={back} homeHref="/settings" pages={PAGES} />);
}

describe('SettingsNav', () => {
    test('the way back names the page, keeps the whole name as its tooltip and shows its category dot', () => {
        renderNav({ href: readerCategoryHref('photos'), label: 'Photos', color: 'var(--color-field-coral)' });

        const back = screen.getByRole('link', { name: 'Back to Photos' });

        expect(back.getAttribute('href')).toBe('/category/photos');
        expect(back.getAttribute('title')).toBe('Back to Photos');
        expect(back.querySelector('.field-dot')?.getAttribute('style')).toContain('var(--color-field-coral)');
    });

    test('All Items has no dot', () => {
        renderNav({ href: '/all', label: 'Front Page', color: null });

        expect(screen.getByRole('link', { name: 'Back to Front Page' }).querySelector('.field-dot')).toBeNull();
    });

    test('the Settings heading leads to the home and is marked there', () => {
        path.name = '/settings';
        renderNav({ href: '/all', label: 'Front Page', color: null });

        const home = screen.getByRole('link', { name: 'Settings' });

        expect(home.closest('h2')).not.toBeNull();
        expect(home.getAttribute('href')).toBe('/settings');
        expect(home.getAttribute('aria-current')).toBe('page');
        expect(screen.getByRole('link', { name: 'Subscriptions' }).getAttribute('aria-current')).toBeNull();
    });

    test('on a section\'s page its row is the current one, the heading isn\'t', () => {
        path.name = '/settings/subscriptions';
        renderNav({ href: '/all', label: 'Front Page', color: null });

        expect(screen.getByRole('link', { name: 'Subscriptions' }).getAttribute('aria-current')).toBe('page');
        expect(screen.getByRole('link', { name: 'Settings' }).getAttribute('aria-current')).toBeNull();
    });
});
