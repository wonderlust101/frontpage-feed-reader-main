// SearchPalette: Ctrl/⌘ K or the toolbar button opens the modal, typing filters the results, the arrow keys move the
// active one and Enter opens it, and a click on the backdrop closes it. The test DOM doesn't autofocus on showModal(),
// so the tests type and press keys on the input directly.

import { navigations, trackNavigations } from '../../../helpers/navigation';
import { withDom } from '../../../helpers/dom';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'bun:test';
import type { ShellCategory, ShellView } from '../../../../src/components/app-shell/nav-entries';
import { SearchPalette } from '../../../../src/components/app-shell/search/search-palette';
import { readerCategoryHref, READER_HOME, SUBSCRIPTIONS_PAGE } from '../../../../src/lib/routes';

withDom();

beforeEach(trackNavigations);

const VIEWS: ShellView[] = [
    { href: READER_HOME, label: 'Feed', icon: 'all-items' },
    { href: SUBSCRIPTIONS_PAGE, label: 'Settings', icon: 'settings' },
];

const CATEGORIES: ShellCategory[] = [
    { href: readerCategoryHref('design'), name: 'Design', color: 'var(--color-field-sky)' },
    { href: readerCategoryHref('film'), name: 'Film', color: 'var(--color-field-coral)' },
];

function renderPalette() {
    render(<SearchPalette views={VIEWS} categories={CATEGORIES} currentCategoryHref={null} />);
}

function dialog(): HTMLDialogElement {
    const element = document.querySelector('dialog');

    if (!element)
        throw new Error('no palette dialog');

    return element;
}

function input(): HTMLElement {
    return screen.getByRole('combobox', { name: 'Search and jump' });
}

// The results, not the "Search in" select's own options.
function results(): HTMLElement[] {
    return within(screen.getByRole('listbox', { name: 'Results' })).getAllByRole('option');
}

function resultTitles(): string[] {
    return results().map((option) => option.querySelector('.truncate')?.textContent ?? '');
}

// Which result the input's aria-activedescendant points at.
function activePosition(): number {
    return results().findIndex((option) => option.id === input().getAttribute('aria-activedescendant'));
}

function openWithShortcut() {
    act(() => {
        fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    });
}

describe('SearchPalette', () => {
    test('Ctrl K, ⌘ K and the toolbar button open it; a plain k doesn’t', () => {
        renderPalette();

        fireEvent.keyDown(window, { key: 'k' });
        expect(dialog().open).toBe(false);

        openWithShortcut();
        expect(dialog().open).toBe(true);

        act(() => dialog().close());
        act(() => {
            fireEvent.keyDown(window, { key: 'K', metaKey: true });
        });
        expect(dialog().open).toBe(true);

        act(() => dialog().close());
        act(() => screen.getByRole('button', { name: /^Search and jump/ }).click());
        expect(dialog().open).toBe(true);
    });

    test('before a query it lists the views and categories; typing narrows them', () => {
        renderPalette();
        openWithShortcut();

        expect(resultTitles()).toEqual(expect.arrayContaining(['Feed', 'Settings', 'Design', 'Film']));

        fireEvent.change(input(), { target: { value: 'fil' } });

        expect(resultTitles()).toEqual(['Film']);
    });

    test('↓ and ↑ move the active option and wrap at either end', () => {
        renderPalette();
        openWithShortcut();

        const last = results().length - 1;

        expect(activePosition()).toBe(0);
        fireEvent.keyDown(input(), { key: 'ArrowDown' });
        expect(activePosition()).toBe(1);
        fireEvent.keyDown(input(), { key: 'ArrowUp' });
        fireEvent.keyDown(input(), { key: 'ArrowUp' });
        expect(activePosition()).toBe(last);
        fireEvent.keyDown(input(), { key: 'ArrowDown' });
        expect(activePosition()).toBe(0);
    });

    test('Enter opens the active option and closes the palette', () => {
        renderPalette();
        openWithShortcut();

        fireEvent.change(input(), { target: { value: 'fil' } });
        fireEvent.keyDown(input(), { key: 'Enter' });

        expect(navigations.at(-1)).toBe(readerCategoryHref('film'));
        expect(dialog().open).toBe(false);
    });

    test('with nothing matching, Enter does nothing and the palette says so', () => {
        renderPalette();
        openWithShortcut();

        fireEvent.change(input(), { target: { value: 'zzz' } });
        fireEvent.keyDown(input(), { key: 'Enter' });

        expect(screen.getByRole('status').textContent).toContain('Nothing matches “zzz”');
        expect(navigations).toEqual([]);
        expect(dialog().open).toBe(true);
    });

    test('a click on the backdrop closes it; a click inside doesn’t', () => {
        renderPalette();
        openWithShortcut();

        fireEvent.click(input());
        expect(dialog().open).toBe(true);

        fireEvent.click(dialog());
        expect(dialog().open).toBe(false);
    });
});
