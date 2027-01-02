// SearchPalette: Ctrl/⌘ K or the toolbar button opens the modal, typing filters the results, the arrow keys move the
// active one and Enter opens it (or runs a command), and a click on the backdrop closes it. The test DOM doesn't autofocus on showModal(),
// so the tests type and press keys on the input directly.

import { navigations, trackNavigations } from '../../../helpers/navigation';
import { withDom } from '../../../helpers/dom';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, jest, mock, spyOn, test } from 'bun:test';
import type { ShellCategory, ShellView } from '../../../../src/components/app-shell/nav-entries';
import { SearchPalette } from '../../../../src/components/app-shell/search/search-palette';
import type { DiscoverSearch } from '../../../../src/components/app-shell/search/search-results';
import { readerCategoryHref, readerFeedHref, READER_HOME, SUBSCRIPTIONS_PAGE } from '../../../../src/lib/routes';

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

const SOURCES = [{ href: readerFeedHref('f-flaky'), name: 'Flaky Server Blog', detail: 'Design', categoryHref: readerCategoryHref('design') }];

function renderPalette() {
    render(<SearchPalette views={VIEWS} categories={CATEGORIES} sources={SOURCES} currentCategoryHref={null} />);
}

function dialog(): HTMLDialogElement {
    const element = document.querySelector('dialog');

    if (!element)
        throw new Error('no palette dialog');

    return element;
}

function input(): HTMLElement {
    return screen.getByRole('combobox', { name: 'Search and Jump' });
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

// What stands in the list's place when nothing matches.
const noResults = () => dialog().querySelector('.type-title')?.parentElement ?? null;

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
        act(() => screen.getByRole('button', { name: /^Search and Jump/ }).click());
        expect(dialog().open).toBe(true);
    });

    test('before a query it lists the views and categories; typing narrows them', () => {
        renderPalette();
        openWithShortcut();

        expect(resultTitles()).toEqual(expect.arrayContaining(['Feed', 'Settings', 'Design', 'Film']));

        fireEvent.change(input(), { target: { value: 'fil' } });

        expect(resultTitles()).toEqual(['Film']);
    });

    test('the "in" select keeps only the feeds of the category picked', () => {
        renderPalette();
        openWithShortcut();
        fireEvent.change(input(), { target: { value: 'flaky' } });

        expect(resultTitles()).toEqual(['Flaky Server Blog']);

        fireEvent.change(screen.getByRole('combobox', { name: 'Search in' }), { target: { value: readerCategoryHref('film') } });

        expect(screen.queryByRole('listbox', { name: 'Results' }) === null).toBe(true);
        expect(screen.getByText('Nothing Matches “flaky”')).toBeTruthy();

        fireEvent.change(screen.getByRole('combobox', { name: 'Search in' }), { target: { value: readerCategoryHref('design') } });

        expect(resultTitles()).toEqual(['Flaky Server Blog']);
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

    test('opening a result tells the shell which page it jumped to, so it can focus the heading', () => {
        const onJump = mock();

        render(<SearchPalette views={VIEWS} categories={CATEGORIES} sources={SOURCES} currentCategoryHref={null} onJump={onJump} />);
        openWithShortcut();
        fireEvent.change(input(), { target: { value: 'fil' } });
        fireEvent.keyDown(input(), { key: 'Enter' });

        expect(onJump).toHaveBeenCalledWith(readerCategoryHref('film'));
    });

    test('a result name carries its full text as a title, for when it is cut off', () => {
        render(<SearchPalette views={VIEWS} categories={CATEGORIES} sources={SOURCES} currentCategoryHref={null} />);
        openWithShortcut();
        fireEvent.change(input(), { target: { value: 'fil' } });

        // Not one of the "in" select's.
        const name = screen.getByRole('listbox').querySelector('[role="option"] [title]');

        expect(name?.textContent).toStartWith('Film');
        expect(name?.getAttribute('title')).toBe(name?.textContent ?? null);
        // By the name's own direction: a Hebrew or Arabic one is cut at its end too.
        expect(name?.getAttribute('dir')).toBe('auto');
    });

    test('a command (Add feed) runs instead of navigating, after the palette closes', () => {
        const runs: boolean[] = [];

        render(
            <SearchPalette
                commands={[{ label: 'Add Feed', icon: 'add-feed', keywords: ['subscribe'], run: () => runs.push(dialog().open) }]}
                views={VIEWS}
                categories={CATEGORIES}
                currentCategoryHref={null}
            />,
        );
        openWithShortcut();

        fireEvent.change(input(), { target: { value: 'subscr' } });
        expect(resultTitles()).toEqual(['Add Feed']);
        fireEvent.keyDown(input(), { key: 'Enter' });

        expect(runs).toEqual([false]);
        expect(navigations).toEqual([]);
    });

    test('with nothing matching, Enter does nothing and the palette says so', () => {
        renderPalette();
        openWithShortcut();

        fireEvent.change(input(), { target: { value: 'zzz' } });
        fireEvent.keyDown(input(), { key: 'Enter' });

        expect(noResults()?.textContent).toContain('Nothing Matches “zzz”');
        expect(navigations).toEqual([]);
        expect(dialog().open).toBe(true);
    });

    test('what couldn’t be searched shows over the results once there is a query, and nothing found says it may be in there', () => {
        render(<SearchPalette views={VIEWS} categories={CATEGORIES} currentCategoryHref={null} notice={{ lost: 'feeds', bar: <p>Your Feeds Didn’t Show Up</p> }} />);
        openWithShortcut();

        expect(screen.queryByText('Your Feeds Didn’t Show Up')).toBeNull();

        fireEvent.change(input(), { target: { value: 'design' } });
        expect(screen.getByText('Your Feeds Didn’t Show Up')).toBeTruthy();
        expect(resultTitles()).toEqual(['Design']);

        fireEvent.change(input(), { target: { value: 'zzz' } });
        expect(noResults()?.textContent).toBe('Nothing Matches “zzz” So FarIt could be one of your feeds, which didn’t load.');
    });

    test('once the rest loads, focus goes from its Try Again back to the field', () => {
        const palette = (notice: ReactNode) => <SearchPalette views={VIEWS} categories={CATEGORIES} currentCategoryHref={null} notice={notice ? { lost: 'feeds', bar: notice } : undefined} />;
        const { rerender } = render(palette(<button type="button">Try Again</button>));

        openWithShortcut();
        fireEvent.change(input(), { target: { value: 'design' } });
        screen.getByRole('button', { name: 'Try Again' }).focus();
        rerender(palette(null));

        expect(document.activeElement === input()).toBe(true);
    });

    test('a click on the backdrop closes it; a click inside doesn’t', () => {
        renderPalette();
        openWithShortcut();

        fireEvent.click(input());
        expect(dialog().open).toBe(true);

        fireEvent.click(dialog());
        expect(dialog().open).toBe(false);
    });

    // The browser's click is then on what holds both ends: the dialog.
    test('text selected in the field and let go of outside leaves it open', () => {
        renderPalette();
        openWithShortcut();
        fireEvent.pointerDown(input());
        fireEvent.click(dialog());
        expect(dialog().open).toBe(true);

        fireEvent.pointerDown(dialog());
        fireEvent.click(dialog());
        expect(dialog().open).toBe(false);
    });

    test('typing a feed name lists it under Feeds', () => {
        renderPalette();
        openWithShortcut();

        fireEvent.change(input(), { target: { value: 'flaky' } });

        expect(screen.getByRole('group', { name: 'Feeds' })).toBeTruthy();
        expect(resultTitles()).toEqual(['Flaky Server Blog']);
    });

    test('the field and the empty hint say feeds are searchable', () => {
        render(<SearchPalette views={[]} categories={[]} currentCategoryHref={null} />);
        openWithShortcut();

        expect(input().getAttribute('placeholder')).toBe('Views, categories, feeds');
        expect(noResults()?.textContent).toContain('Type a view, a category or a feed.');
    });

    test('the active option is selected and carries a forced-colours outline', () => {
        renderPalette();
        openWithShortcut();

        const [first, second] = results();

        expect(first?.getAttribute('aria-selected')).toBe('true');
        expect(first?.className).toContain('forced-colors:outline-[Highlight]');
        expect(second?.className).not.toContain('forced-colors:outline');
    });

    afterEach(() => mock.restore());

    test('moving with ↓ scrolls the active option into view', () => {
        const scroll = spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => {});

        renderPalette();
        openWithShortcut();

        for (let press = 0; press < 3; press++)
            fireEvent.keyDown(input(), { key: 'ArrowDown' });

        expect(scroll).toHaveBeenCalledTimes(3);
        expect(scroll).toHaveBeenLastCalledWith({ block: 'nearest' });
    });

    test('Tab while composing text is left to the input method', () => {
        renderPalette();
        openWithShortcut();

        const cancel = screen.getByRole('button', { name: 'Cancel' });

        cancel.focus();
        fireEvent.keyDown(cancel, { key: 'Tab', isComposing: true });

        expect(document.activeElement).toBe(cancel);
    });

    // Enter accepts the word being composed in a Japanese, Chinese or Korean keyboard.
    test.each([
        ['as most browsers send it', { isComposing: true }],
        ['as Safari does, once the word is done', { isComposing: false, keyCode: 229 }],
    ])('Enter while composing text opens nothing (%s)', (_, sent) => {
        renderPalette();
        openWithShortcut();
        fireEvent.change(input(), { target: { value: 'design' } });
        fireEvent.keyDown(input(), { key: 'Enter', ...sent });

        expect(navigations).toEqual([]);
        expect(dialog().open).toBe(true);
    });

    describe('what a screen reader hears', () => {
        const heard = () => dialog().querySelector('[role="status"].sr-only')?.textContent;
        const type = (value: string) => fireEvent.change(input(), { target: { value } });

        beforeEach(() => void jest.useFakeTimers());

        afterEach(() => {
            act(() => void jest.runOnlyPendingTimers());
            jest.useRealTimers();
        });

        test('how much was found, once the reader stops typing', () => {
            renderPalette();
            openWithShortcut();
            expect(heard()).toBe('');

            type('se');
            type('e');
            act(() => void jest.advanceTimersByTime(500));
            expect(heard()).toBe('');
            act(() => void jest.advanceTimersByTime(200));
            expect(heard()).toBe(`${results().length} results`);

            // As many again: said again.
            type('se');
            type('e');
            expect(heard()).toBe('');
            act(() => void jest.advanceTimersByTime(700));
            expect(heard()).toBe(`${results().length} results`);
        });

        test('nothing found while the feeds were missing is said again once they have come', () => {
            const palette = (lost?: string) => (
                <SearchPalette views={VIEWS} categories={CATEGORIES} currentCategoryHref={null} notice={lost ? { lost, bar: null } : undefined} />
            );
            const { rerender } = render(palette('feeds'));

            openWithShortcut();
            type('zzz');
            act(() => void jest.advanceTimersByTime(700));
            expect(heard()).toBe('Nothing Matches “zzz” So Far. It could be one of your feeds, which didn’t load.');

            rerender(palette());
            act(() => void jest.advanceTimersByTime(700));
            expect(heard()).toBe('Nothing Matches “zzz”. Try fewer letters, or another word.');
        });

        test('one, and then none, in the words that take the list’s place', () => {
            renderPalette();
            openWithShortcut();
            type('film');
            act(() => void jest.advanceTimersByTime(700));
            expect(heard()).toBe('1 result');

            type('knitting');
            act(() => void jest.advanceTimersByTime(700));
            expect(heard()).toBe('Nothing Matches “knitting”. Try fewer letters, or another word.');
            expect(noResults()?.textContent).toContain('knitting');
            // One status, there before its words: two would both speak.
            expect(dialog().querySelectorAll('[role="status"]')).toHaveLength(1);
        });
    });

    test('Ctrl K leaves an open question alone; over the menu drawer it opens', () => {
        renderPalette();

        const other = document.createElement('dialog');

        document.body.append(other);
        other.showModal();
        openWithShortcut();
        expect(dialog().open).toBe(false);

        other.toggleAttribute('data-drawer', true);
        openWithShortcut();
        expect(dialog().open).toBe(true);
        other.remove();
    });

    test('a result opened over the menu closes the menu too: the page would load behind it', () => {
        renderPalette();

        const drawer = document.createElement('dialog');

        drawer.toggleAttribute('data-drawer', true);
        document.body.append(drawer);
        drawer.showModal();
        openWithShortcut();
        fireEvent.change(input(), { target: { value: 'design' } });
        fireEvent.keyDown(input(), { key: 'Enter' });

        expect([navigations.length, dialog().open, drawer.open]).toEqual([1, false, false]);
        drawer.remove();
    });

    test('Tab on the last control goes to the input, and Shift+Tab on the input to the last control', () => {
        renderPalette();
        openWithShortcut();

        const cancel = screen.getByRole('button', { name: 'Cancel' });

        act(() => cancel.focus());
        fireEvent.keyDown(cancel, { key: 'Tab' });
        expect(document.activeElement).toBe(input());

        fireEvent.keyDown(input(), { key: 'Tab', shiftKey: true });
        expect(document.activeElement).toBe(cancel);
    });
});

describe('SearchPalette with Discover', () => {
    const found = { isLoading: false, feeds: [{ href: '/discover?feed=nasa' as const, name: 'NASA', detail: 'Science' }] };

    function renderWithDiscover(find: DiscoverSearch['find'], want = () => {}) {
        render(<SearchPalette commands={[{ label: 'Add Feed', icon: 'add-feed', run: () => {} }]} views={VIEWS} categories={CATEGORIES} currentCategoryHref={null} discover={{ want, find }} />);
        openWithShortcut();
    }

    function type(value: string) {
        fireEvent.change(input(), { target: { value } });
    }

    test('it says it wants the feeds only once something is typed, and the field names topics', () => {
        const want = mock();

        renderWithDiscover(() => found, want);
        expect(input().getAttribute('placeholder')).toBe('Views, categories, feeds, topics');
        type('  ');
        expect(want).not.toHaveBeenCalled();
        type('na');
        expect(want).toHaveBeenCalled();
        expect(resultTitles()).toEqual(['NASA']);
        fireEvent.keyDown(input(), { key: 'Enter' });
        expect(navigations.at(-1)).toBe('/discover?feed=nasa');
    });

    test('an address’s command is the first result of all', () => {
        const run = mock();

        renderWithDiscover((query) => ({ ...found, address: { label: 'Add Feed from nasa.gov', icon: 'add-feed', keywords: [query], run } }));
        type('NASA.gov');
        expect(resultTitles()).toEqual(['Add Feed from nasa.gov', 'NASA']);
        fireEvent.keyDown(input(), { key: 'Enter' });
        expect(run).toHaveBeenCalled();
    });

    test('a search in one category leaves Discover’s feeds out', () => {
        renderWithDiscover(() => found);
        type('na');
        fireEvent.change(screen.getByRole('combobox', { name: 'Search in' }), { target: { value: readerCategoryHref('film') } });
        expect(screen.queryByRole('group', { name: 'On Discover' })).toBeNull();
    });

    test('Tab reaches Browse Discover, and wraps from it', () => {
        renderWithDiscover(() => ({ isLoading: false, feeds: [] }));
        type('zzz');

        const link = screen.getByRole('link', { name: 'Browse Discover' });

        act(() => input().focus());
        fireEvent.keyDown(input(), { key: 'Tab', shiftKey: true });
        expect(document.activeElement).toBe(link);
        fireEvent.keyDown(link, { key: 'Tab' });
        expect(document.activeElement).toBe(input());
    });

    test('a search in one category doesn’t wait for Discover’s feeds', () => {
        renderWithDiscover(() => ({ isLoading: true, feeds: [] }));
        type('zzz');
        fireEvent.change(screen.getByRole('combobox', { name: 'Search in' }), { target: { value: readerCategoryHref('film') } });
        expect(noResults()?.textContent).toContain('zzz');
    });

    test('nothing found leads to Discover, and waits for the feeds before saying so', () => {
        renderWithDiscover(() => ({ isLoading: true, feeds: [] }));
        type('zzz');
        expect(noResults()).toBeNull();
        cleanup();

        renderWithDiscover(() => ({ isLoading: false, feeds: [] }));
        type('zzz');
        expect(noResults()?.textContent).toContain('Try fewer letters, or see what’s on Discover.');
        fireEvent.click(screen.getByRole('link', { name: 'Browse Discover' }));
        expect(dialog().open).toBe(false);
    });
});
