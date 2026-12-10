// CategoryList: the row being renamed is drawn by the shell's editor (asked for that row only), and the list's keys as a
// keyboard user meets them: one Tab stop, arrows, → and ←, type-ahead, Shift+F10, F2 and Alt+↓.

import '../../../helpers/navigation';
import { withDom } from '../../../helpers/dom';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, jest, test } from 'bun:test';
import { rowKey } from '../../../../src/components/app-shell/arrange/arrange-kit';
import type { Arrange } from '../../../../src/components/app-shell/arrange/arrange-kit';
import { CategoryList, type ShellCategoryListProps } from '../../../../src/components/app-shell/category-list/category-list';
import type { ShellCategory } from '../../../../src/components/app-shell/nav-entries';
import { READER_HOME, readerCategoryHref, readerFeedHref } from '../../../../src/lib/routes';

withDom();

const DESIGN: ShellCategory = {
    href: readerCategoryHref('design'),
    name: 'Design',
    color: '',
    feeds: [
        { href: readerFeedHref('f-css'), name: 'CSS-Tricks', color: '', tile: 'C' },
        { href: readerFeedHref('f-ux'), name: 'UX Collective', color: '', tile: 'U' },
    ],
};
const FILM: ShellCategory = { href: readerCategoryHref('film'), name: 'Film', color: '' };
const NEWS: ShellCategory = { href: readerCategoryHref('news'), name: 'World news', color: '' };

function arrange(): Arrange {
    return { pinned: true, categories: true, onMove: jest.fn(), onDropFeed: jest.fn(), onPin: jest.fn(), onUnpin: jest.fn() };
}

// The list as the reader's sidebar draws it: every category with a menu ("⋯" is a plain button here), arrange on.
function renderList(settings: Partial<ShellCategoryListProps> = {}, categories = [DESIGN, FILM, NEWS]) {
    const menu = jest.fn();
    const spies = { onStart: jest.fn(), onToggle: jest.fn(), arrange: arrange() };

    render(
        <CategoryList
            homeHref={READER_HOME}
            categories={categories}
            currentHref={null}
            rowMenu={(row) => (
                <button type="button" tabIndex={-1} className="row-menu-trigger" onClick={() => menu(row.name)}>
                    ⋯
                </button>
            )}
            rename={{ editingKey: null, editor: () => null, onStart: spies.onStart }}
            expansion={{ expanded: new Set(), onToggle: spies.onToggle }}
            arrange={spies.arrange}
            {...settings}
        />,
    );

    return { menu, ...spies };
}

function link(name: RegExp): HTMLElement {
    return screen.getByRole('link', { name });
}

function press(key: string, options: { shiftKey?: boolean; altKey?: boolean } = {}): boolean {
    return fireEvent.keyDown(document.activeElement ?? document.body, { key, ...options });
}

describe('CategoryList', () => {
    test('asks the editor for the row being renamed only, and draws it in that row', async () => {
        const rowEditor = jest.fn((row: ShellCategory) => <p>Editing {row.name}</p>);

        render(
            <CategoryList
                homeHref={READER_HOME}
                categories={[DESIGN, FILM]}
                currentHref={null}
                rename={{ editingKey: rowKey('categories', DESIGN.href), editor: rowEditor, onStart: jest.fn() }}
                expansion={{ expanded: new Set([DESIGN.href]), onToggle: jest.fn() }}
            />,
        );

        await waitFor(() => expect(screen.getByRole('link', { name: /CSS-Tricks/ })).toBeTruthy());
        expect(screen.getByText('Editing Design')).toBeTruthy();
        expect(screen.queryByRole('link', { name: /^Design/ })).toBeNull();
        expect(screen.getByRole('link', { name: /^Film/ })).toBeTruthy();
        expect(screen.getByRole('link', { name: /UX Collective/ })).toBeTruthy();
        expect(rowEditor.mock.calls.length).toBeGreaterThan(0);
        expect(rowEditor.mock.calls.every(([row]) => row.href === DESIGN.href)).toBe(true);
    });
});

// Unfolded, a category's feeds show their own marks, so its row's would only repeat them.
describe('All items', () => {
    test('shows the total unread count when given one, as the categories show theirs', () => {
        renderList({ homeCount: 28 });

        expect(link(/^All items/).textContent).toContain('28');
    });

    test('shows no count without one (a guest)', () => {
        renderList();

        expect(link(/^All items/).textContent).toBe('All items');
    });
});

describe('health marks', () => {
    const SICK: ShellCategory = {
        ...DESIGN,
        health: { state: 'dead', label: '1 feed needs attention' },
        feeds: [{ href: readerFeedHref('f-css'), name: 'CSS-Tricks', color: '', tile: 'C', health: { state: 'dead', label: 'Stopped working' } }, ...(DESIGN.feeds ?? []).slice(1)],
    };
    const INBOX: ShellCategory = { href: readerCategoryHref('uncategorized'), name: 'Uncategorized', color: '', icon: 'empty-inbox', health: { state: 'failing', label: '1 feed needs attention' } };

    function markIn(name: RegExp): string | null | undefined {
        return link(name).querySelector('[data-health]')?.getAttribute('data-health');
    }

    test('a folded category shows its mark, and so does Uncategorized', () => {
        renderList({}, [INBOX, SICK, FILM]);

        expect(markIn(/^Design/)).toBe('dead');
        expect(markIn(/^Uncategorized/)).toBe('failing');
        expect(markIn(/^Film/)).toBeUndefined();
    });

    test('unfolded, the category drops its mark and the broken feed shows its own', async () => {
        renderList({ expansion: { expanded: new Set([SICK.href]), onToggle: jest.fn() } }, [SICK, FILM]);
        await waitFor(() => expect(link(/CSS-Tricks/)).toBeTruthy());

        expect(markIn(/^Design/)).toBeUndefined();
        expect(markIn(/CSS-Tricks/)).toBe('dead');
        expect(markIn(/UX Collective/)).toBeUndefined();
    });
});

describe('the list\'s keys', () => {
    test('the list is one Tab stop, and the stop follows focus', () => {
        renderList();

        expect(link(/^All items/).getAttribute('tabindex')).toBeNull();
        expect(link(/^Design/).getAttribute('tabindex')).toBe('-1');

        act(() => link(/^Film/).focus());

        expect(link(/^Film/).getAttribute('tabindex')).toBeNull();
        expect(link(/^All items/).getAttribute('tabindex')).toBe('-1');
    });

    test('↓ and ↑ step between rows, Home and End go to the ends, and the ends hold', () => {
        renderList();
        act(() => link(/^All items/).focus());

        press('ArrowDown');
        expect(document.activeElement).toBe(link(/^Design/));
        press('End');
        expect(document.activeElement).toBe(link(/^World news/));
        press('ArrowDown');
        expect(document.activeElement).toBe(link(/^World news/));
        press('Home');
        expect(document.activeElement).toBe(link(/^All items/));
    });

    test('→ unfolds a folded category', () => {
        const spies = renderList();

        act(() => link(/^Design/).focus());
        press('ArrowRight');
        expect(spies.onToggle).toHaveBeenCalledWith(DESIGN.href);
    });

    test('in an open category, → goes to its first feed and ← from a feed goes up to the category', async () => {
        renderList({ expansion: { expanded: new Set([DESIGN.href]), onToggle: jest.fn() } });
        await waitFor(() => expect(link(/CSS-Tricks/)).toBeTruthy());

        act(() => link(/^Design/).focus());
        press('ArrowRight');
        await waitFor(() => expect(document.activeElement).toBe(link(/CSS-Tricks/)));
        press('ArrowLeft');
        await waitFor(() => expect(document.activeElement).toBe(link(/^Design/)));
    });

    // Letters within 700 ms of each other are one run ("wo"); after a pause a letter starts a new one.
    test('typing goes to a name: a run of letters, then a new run after a pause', async () => {
        renderList();
        act(() => link(/^All items/).focus());

        press('w');
        press('o');
        expect(document.activeElement).toBe(link(/^World news/));

        await new Promise((resolve) => setTimeout(resolve, 800));
        press('f');
        expect(document.activeElement).toBe(link(/^Film/));
    });

    test('Shift+F10 and the Menu key open the row\'s menu; F2 renames it', () => {
        const { menu, ...spies } = renderList();

        act(() => link(/^Design/).focus());
        press('F10', { shiftKey: true });
        press('ContextMenu');
        press('F2');

        expect(menu.mock.calls).toEqual([['Design'], ['Design']]);
        expect(spies.onStart).toHaveBeenCalledWith(DESIGN, 'categories');
    });

    test('Alt+↓ moves a category, and focus stays on it', async () => {
        const spies = renderList();

        act(() => link(/^Design/).focus());
        expect(press('ArrowDown', { altKey: true })).toBe(false);
        expect(spies.arrange.onMove).toHaveBeenCalledWith(DESIGN, 'categories', 'down');
        await waitFor(() => expect(document.activeElement).toBe(link(/^Design/)));
    });

    test('Alt+↓ on the only category does nothing', () => {
        const spies = renderList({}, [FILM]);

        act(() => link(/^Film/).focus());
        press('ArrowDown', { altKey: true });
        expect(spies.arrange.onMove).not.toHaveBeenCalled();
    });

    test('Shift with an arrow is left to the browser', () => {
        renderList();
        act(() => link(/^Design/).focus());

        expect(press('ArrowDown', { shiftKey: true })).toBe(true);
        expect(document.activeElement).toBe(link(/^Design/));
    });
});
