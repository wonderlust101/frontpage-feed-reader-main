// ShellSidebar: the toggle on its first row beside the action, and closed, a rail (its given places, or All Items and
// the categories) keeping the toggle and hiding the rest (`sidebar-collapsed:invisible`: no tab stop, no screen reader).

import '../../../helpers/navigation';
import { withDom } from '../../../helpers/dom';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'bun:test';
import { ShellProvider } from '../../../../src/components/app-shell/shell-context';
import { ShellSidebar } from '../../../../src/components/app-shell/sidebar/shell-sidebar';
import { READER_HOME, readerCategoryHref } from '../../../../src/lib/routes';

withDom();

afterEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.sidebar;
});

function renderSidebar() {
    render(
        <ShellProvider homeHref={READER_HOME} sections={[]} previews={[]} categories={[]} pinned={[]} nav={<a href="#all-items">Front Page</a>}>
            <ShellSidebar id="shell-sidebar" action={<button type="button">Add Feed</button>} />
        </ShellProvider>,
    );

    return screen.getByRole('button', { name: 'Sidebar' });
}

describe('ShellSidebar rail', () => {
    test('a category whose name starts with an emoji has the whole emoji as its letter', () => {
        const categories = [{ href: readerCategoryHref('games'), name: '🎮 Games', color: 'var(--color-field-coral)' }];

        render(
            <ShellProvider homeHref={READER_HOME} sections={[]} previews={[]} categories={categories} pinned={[]} nav={null}>
                <ShellSidebar id="shell-sidebar" />
            </ShellProvider>,
        );

        expect(screen.getByRole('link', { name: '🎮 Games' }).textContent).toBe('🎮');
    });

    test('given places (Settings\' pages), the rail lists them under its own name, the way back first, and marks the current one', () => {
        const rail = {
            label: 'Settings pages',
            back: { href: '/all' as const, name: 'Back to Front Page', color: 'var(--color-field-lemon)', icon: 'back' as const },
            places: [{ href: '/settings/subscriptions' as const, name: 'Subscriptions', color: 'var(--color-field-lemon)', icon: 'feed' as const }],
            current: '/settings/subscriptions',
        };
        const categories = [{ href: readerCategoryHref('photos'), name: 'Photos', color: 'var(--color-field-coral)' }];

        render(
            <ShellProvider homeHref={READER_HOME} sections={[]} previews={[]} categories={categories} pinned={[]} nav={null} rail={rail}>
                <ShellSidebar id="shell-sidebar" />
            </ShellProvider>,
        );

        const links = within(screen.getByRole('navigation', { name: 'Settings pages', hidden: true })).getAllByRole('link', { hidden: true });

        expect(links.map((link) => link.getAttribute('aria-label'))).toEqual(['Back to Front Page', 'Subscriptions']);
        expect(links[1]?.getAttribute('aria-current')).toBe('page');
    });

    test('without places, the rail lists All Items and the categories', () => {
        const categories = [{ href: readerCategoryHref('photos'), name: 'Photos', color: 'var(--color-field-coral)' }];

        render(
            <ShellProvider homeHref={READER_HOME} sections={[]} previews={[]} categories={categories} pinned={[]} nav={null}>
                <ShellSidebar id="shell-sidebar" />
            </ShellProvider>,
        );

        const links = within(screen.getByRole('navigation', { name: 'Lists', hidden: true })).getAllByRole('link', { hidden: true });

        expect(links.map((link) => link.getAttribute('aria-label'))).toEqual(['Front Page', 'Photos']);
    });
});

describe('ShellSidebar', () => {
    test('the toggle leads the first row, beside the action', () => {
        const toggle = renderSidebar();
        const action = screen.getByRole('button', { name: 'Add Feed' });

        expect(screen.getByRole('complementary', { name: 'Sidebar' }).firstElementChild?.contains(toggle)).toBe(true);
        expect(toggle.compareDocumentPosition(action) === Node.DOCUMENT_POSITION_FOLLOWING).toBe(true);
    });

    test('the toggle flips aria-expanded and the saved preference', () => {
        const toggle = renderSidebar();

        expect(toggle.getAttribute('aria-expanded')).toBe('true');

        act(() => fireEvent.click(toggle));

        expect(toggle.getAttribute('aria-expanded')).toBe('false');
        expect(localStorage.getItem('frontpage-sidebar')).toBe('collapsed');
        expect(document.documentElement.dataset.sidebar).toBe('collapsed');

        act(() => fireEvent.click(toggle));

        expect(toggle.getAttribute('aria-expanded')).toBe('true');
        expect(localStorage.getItem('frontpage-sidebar')).toBeNull();
    });

    test('closed, the toggle stays in the rail while the action and the list hide', () => {
        const toggle = renderSidebar();

        act(() => fireEvent.click(toggle));

        const hidden = (element: Element | null) => Boolean(element?.closest('.sidebar-collapsed\\:invisible'));

        expect(hidden(toggle)).toBe(false);
        expect(hidden(screen.getByRole('button', { name: 'Add Feed' }))).toBe(true);
        expect(hidden(screen.getByRole('link', { name: 'Front Page' }))).toBe(true);
    });
});

describe('ShellSidebar previews', () => {
    // The list's and the article's account offer is the region "With an account"; the sidebar's locked rows, on the same
    // page, need a name of their own.
    test('the locked rows are a region named apart from the account offer, under the same visible heading', () => {
        const previews = [{ href: '/sign-up' as const, label: 'Saved', icon: 'saved' as const, preview: 'Keep articles for later.' }];

        render(
            <ShellProvider homeHref={READER_HOME} sections={[]} previews={previews} categories={[]} pinned={[]} nav={null}>
                <ShellSidebar id="shell-sidebar" action={null} />
            </ShellProvider>,
        );

        expect(screen.getByRole('region', { name: 'Views with an account' })).toBeTruthy();
        expect(screen.queryByRole('region', { name: 'With an Account' })).toBeNull();
        expect(screen.getByRole('heading', { level: 2, name: 'With an Account' })).toBeTruthy();
    });
});
