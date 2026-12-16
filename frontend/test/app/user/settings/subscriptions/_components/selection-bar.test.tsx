// The selection bar: Layout for every picked feed or category at once, Move to a category made on the spot, the search
// that narrows the list named (and cleared) while the bar covers the search field, and hints short enough to read.

import '../../../../../helpers/popover';
import { search, trackNavigations } from '../../../../../helpers/navigation';
import { withDom } from '../../../../../helpers/dom';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import { ReaderSession } from '../../../../../../src/app/user/_components/reader-session';
import { SubscriptionsManager } from '../../../../../../src/app/user/settings/subscriptions/_components/subscriptions-manager';
import { FeedbackProvider } from '../../../../../../src/components/feedback/feedback-store';
import { stubApi, type ApiStub } from '../../../../../helpers/api';
import { CATEGORY_LIST, PREFERENCES, SharedLibrary, SUBSCRIPTION_LIST } from '../../../../../helpers/reader';

withDom();

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
    trackNavigations();
});

afterEach(() => {
    api.restore();
    mock.restore();
});

function open(view: 'all' | 'feeds' | 'categories') {
    search.params = new URLSearchParams({ view });
    render(
        <ReaderSession lists={{ categories: CATEGORY_LIST, subscriptions: SUBSCRIPTION_LIST, preferences: PREFERENCES }}>
            <FeedbackProvider>
                <SharedLibrary>
                    <SubscriptionsManager />
                </SharedLibrary>
            </FeedbackProvider>
        </ReaderSession>,
    );
}

function selectRows(...names: string[]) {
    act(() => within(document.querySelector<HTMLElement>('[data-list-head]')!).getByRole('button', { name: 'Select' }).click());

    for (const name of names)
        fireEvent.click(screen.getByRole('checkbox', { name: `Select ${name}` }));
}

const bar = () => document.querySelector<HTMLElement>('[data-bottom-bar]')!;

const writes = (method: string) => api.requests.filter((request) => request.method === method).map(({ path, body }) => ({ path, body }));

describe('SelectionBar', () => {
    test('Layout sets every picked feed\'s layout at once', async () => {
        open('feeds');
        api.answer('PATCH', '/api/subscriptions/s-css', {});
        api.answer('PATCH', '/api/subscriptions/s-ux', {});
        selectRows('CSS-Tricks', 'UX Collective');
        act(() => within(bar()).getByRole('button', { name: 'Layout' }).click());
        act(() => screen.getByRole('menuitemradio', { name: 'Cards' }).click());

        await waitFor(() =>
            expect(writes('PATCH')).toEqual([
                { path: '/api/subscriptions/s-css', body: { layout: 'cards' } },
                { path: '/api/subscriptions/s-ux', body: { layout: 'cards' } },
            ]),
        );
    });

    test('Layout sets every picked category\'s layout too', async () => {
        open('categories');
        api.answer('PATCH', '/api/categories/design', {});
        selectRows('Design');
        act(() => within(bar()).getByRole('button', { name: 'Layout' }).click());
        act(() => screen.getByRole('menuitemradio', { name: 'Media' }).click());

        await waitFor(() => expect(writes('PATCH')).toEqual([{ path: '/api/categories/design', body: { layout: 'media' } }]));
    });

    test('Move to › New category… makes the category, then moves the picked feeds into it', async () => {
        open('feeds');
        api.answer('POST', '/api/categories', { body: { category: { id: 'craft', name: 'Craft', color: null, position: 2, pinPosition: null } } });
        api.answer('PUT', '/api/subscriptions/category', {});
        // A move reads the unread counts again.
        api.answer('GET', '/api/categories', { body: CATEGORY_LIST });
        selectRows('CSS-Tricks');
        act(() => within(bar()).getByRole('button', { name: 'Move to' }).click());
        act(() => screen.getByRole('menuitem', { name: 'New category…' }).click());

        const name = await screen.findByRole('textbox', { name: /name/i });

        fireEvent.change(name, { target: { value: 'Craft' } });
        fireEvent.submit(name.closest('form')!);

        await waitFor(() => expect(writes('PUT')).toEqual([{ path: '/api/subscriptions/category', body: { ids: ['s-css'], categoryId: 'craft' } }]));
    });

    test('a search narrowing the list shows in the bar, and pressing it clears the search and keeps the picks', async () => {
        open('feeds');
        fireEvent.change(screen.getByRole('searchbox', { name: 'Search feeds and categories' }), { target: { value: 'css' } });
        selectRows('CSS-Tricks');

        const chip = await within(bar()).findByRole('button', { name: 'Clear the search “css”' });

        act(() => chip.click());
        expect(screen.getByRole<HTMLInputElement>('searchbox', { name: 'Search feeds and categories' }).value).toBe('');
        expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'Select CSS-Tricks' }).checked).toBe(true);
    });

    test('a category\'s hint says where its feeds go, briefly', () => {
        open('categories');
        selectRows('Design');

        expect(bar().textContent).toContain('2 feeds go to Uncategorized.');
    });

    test('a hint takes Select all\'s place: the list head\'s box still selects all', () => {
        open('categories');
        selectRows('Design');

        expect(within(bar()).queryByRole('button', { name: /^Select all/ })).toBeNull();
    });

    test('with nothing to say, the bar offers Select all', () => {
        open('feeds');
        selectRows('CSS-Tricks', 'Misc');

        expect(within(bar()).getByRole('button', { name: 'Select all 3 feeds' }) !== null).toBe(true);
    });

    test('in All, the feeds a heading picks are named by their category, and Select all is left to the list head', () => {
        open('all');
        selectRows();
        fireEvent.click(screen.getByRole('checkbox', { name: 'Select all feeds in Design' }));

        expect(bar().textContent).toMatch(/feeds? in Design selected/);
        expect(within(bar()).queryByRole('button', { name: /^Select all/ })).toBeNull();
    });

    test('in Feeds, feeds from one category are only counted, and the bar keeps Select all', () => {
        open('feeds');
        selectRows('CSS-Tricks');

        expect(bar().textContent).toContain('1 feed selected');
        expect(within(bar()).getByRole('button', { name: /^Select all/ })).toBeDefined();
    });

    test('Pin pins every picked feed at once', async () => {
        open('feeds');
        api.answer('POST', '/api/pins', { body: {} });
        selectRows('CSS-Tricks', 'UX Collective');
        // A phone's Pin sits on the count's line, a wider screen's among the actions: the same button twice.
        act(() => within(bar()).getAllByRole('button', { name: 'Pin' }).at(-1)!.click());

        await waitFor(() => expect((writes('POST').find((request) => request.path === '/api/pins')?.body as { pins: unknown[] } | undefined)?.pins.length).toBe(2));
    });

    test('categories can be pinned together too', () => {
        open('categories');
        selectRows('Design', 'Film');

        expect(within(bar()).getAllByRole('button', { name: /^(Pin|Unpin)$/ }).length).toBe(2);
    });

    test('Alt+A jumps to the actions, but not from a field being typed in (Option+A types "å" on a Mac)', () => {
        open('feeds');
        selectRows('CSS-Tricks');

        const field = screen.getByRole('searchbox', { name: 'Search feeds and categories' });

        field.focus();
        fireEvent.keyDown(field, { key: 'å', code: 'KeyA', altKey: true });
        expect(document.activeElement === field).toBe(true);
        fireEvent.keyDown(document.body, { key: 'å', code: 'KeyA', altKey: true });
        expect(document.activeElement === within(bar()).getByRole('button', { name: 'Move to' })).toBe(true);
    });
});
