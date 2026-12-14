// ShellSidebar: the toggle on its first row beside the action, and closed, a rail that keeps the toggle and hides the
// rest (`sidebar-collapsed:invisible`, which takes it out of the tab order and away from screen readers).

import '../../../helpers/navigation';
import { withDom } from '../../../helpers/dom';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'bun:test';
import { ShellProvider } from '../../../../src/components/app-shell/shell-context';
import { ShellSidebar } from '../../../../src/components/app-shell/sidebar/shell-sidebar';
import { READER_HOME } from '../../../../src/lib/routes';

withDom();

afterEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset.sidebar;
});

function renderSidebar() {
    render(
        <ShellProvider homeHref={READER_HOME} sections={[]} previews={[]} categories={[]} pinned={[]} nav={<a href="/user">All items</a>}>
            <ShellSidebar id="shell-sidebar" action={<button type="button">Add feed</button>} />
        </ShellProvider>,
    );

    return screen.getByRole('button', { name: 'Sidebar' });
}

describe('ShellSidebar', () => {
    test('the toggle leads the first row, beside the action', () => {
        const toggle = renderSidebar();
        const action = screen.getByRole('button', { name: 'Add feed' });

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
        expect(hidden(screen.getByRole('button', { name: 'Add feed' }))).toBe(true);
        expect(hidden(screen.getByRole('link', { name: 'All items' }))).toBe(true);
    });
});
