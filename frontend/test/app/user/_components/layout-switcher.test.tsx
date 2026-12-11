// LayoutSwitcher: a page's layout as a radio group on its list header, saved through the shell's library; whether the
// layout is the page's own or its parent's is said in its description.

import { withDom } from '../../../helpers/dom';
import type { CategoryListResponse, PageLayout } from '@frontpage/shared';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { useEffect } from 'react';
import { LayoutSwitcher } from '../../../../src/app/user/_components/layout-switcher';
import { ReaderSession } from '../../../../src/app/user/_components/reader-session';
import { FeedbackProvider, useFeedbackStore } from '../../../../src/components/feedback/feedback-store';
import type { ItemScope } from '../../../../src/features/items/items-query';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { CATEGORY_LIST, SharedLibrary, SUBSCRIPTION_LIST } from '../../../helpers/reader';

withDom();

let api: ApiStub;
let feedback: ReturnType<typeof useFeedbackStore> | undefined;

beforeEach(() => {
    api = stubApi();
});

afterEach(() => api.restore());

const PHOTOS: ItemScope = { kind: 'category', id: 'photos' };

const LONG_NAME = 'A Very Long Independent Photography Newsletter Name';

interface Layouts { photos?: PageLayout | null; allItems?: PageLayout; name?: string }

function Probe() {
    const store = useFeedbackStore();

    useEffect(() => {
        feedback = store;
    });

    return null;
}

// The fixtures plus a Photos category, with the layouts a test starts from.
function show({ photos = null, allItems = 'list', name = 'Photos' }: Layouts = {}) {
    const categories: CategoryListResponse = {
        ...CATEGORY_LIST,
        categories: [...CATEGORY_LIST.categories, { id: 'photos', name, color: null, position: 2, pinPosition: null, layout: photos, unread: 0 }],
    };

    return render(
        <ReaderSession lists={{ categories, subscriptions: SUBSCRIPTION_LIST, preferences: { preferences: { layout: allItems, uncategorizedLayout: null } } }}>
            <FeedbackProvider>
                <SharedLibrary>
                    <Probe />
                    <LayoutSwitcher scope={PHOTOS} />
                </SharedLibrary>
            </FeedbackProvider>
        </ReaderSession>,
    );
}

// By its layout's name; the checked one on a following page adds "from <parent>".
function radio(name: string) {
    return screen.getByRole('radio', { name });
}

function checked() {
    return screen.getAllByRole('radio').filter((entry) => entry.getAttribute('aria-checked') === 'true').map((entry) => entry.textContent);
}

function patches() {
    return api.requests.filter((request) => request.method === 'PATCH').map(({ path, body }) => ({ path, body }));
}

// Runs a press inside act, then lets the query cache tell its observers (it does so on the next tick).
async function pressing(run: () => void) {
    await act(async () => {
        run();
        await new Promise((resolve) => setTimeout(resolve, 0));
    });
}

describe('LayoutSwitcher', () => {
    test('a radio group named Layout: List, Media and Cards, the page\'s layout checked and the one tab stop', () => {
        show({ photos: 'media' });

        const radios = within(screen.getByRole('radiogroup', { name: 'Layout' })).getAllByRole('radio');

        expect(radios.map((entry) => entry.textContent)).toEqual(['List', 'Media', 'Cards']);
        expect(radios.map((entry) => entry.getAttribute('aria-checked'))).toEqual(['false', 'true', 'false']);
        expect(radios.map((entry) => entry.tabIndex)).toEqual([-1, 0, -1]);
    });

    test('a page\'s own layout is described, and tooltipped, as the page\'s', () => {
        show({ photos: 'media' });

        const group = screen.getByRole('radiogroup', { name: 'Layout', description: 'Photos layout: Media' });

        expect(group.getAttribute('title')).toBe('Photos layout: Media');
    });

    test('a layout the page takes from its parent names the parent', () => {
        show({ allItems: 'cards' });

        const group = screen.getByRole('radiogroup', { name: 'Layout', description: 'Uses All items\' layout (Cards)' });

        expect(group.getAttribute('title')).toBe('Uses All items\' layout (Cards)');
        expect(checked()).toEqual(['Cards']);
        expect(screen.getByText('from All items').getAttribute('aria-hidden')).toBe('true');
    });

    test('a page with its own layout names no parent beside the switcher', () => {
        show({ photos: 'media' });

        expect(checked()).toEqual(['Media']);
        expect(screen.queryByText(/^from /)).toBeNull();
    });

    test('ArrowRight from Media checks Cards, takes focus there and saves Cards once', async () => {
        api.answer('PATCH', '/api/categories/photos', {});
        show({ photos: 'media' });
        radio('Media').focus();
        await pressing(() => fireEvent.keyDown(radio('Media'), { key: 'ArrowRight' }));

        expect(checked()).toEqual(['Cards']);
        expect(document.activeElement === radio('Cards')).toBe(true);
        expect(patches()).toEqual([{ path: '/api/categories/photos', body: { layout: 'cards' } }]);
    });

    test('ArrowLeft from List goes round to Cards', async () => {
        api.answer('PATCH', '/api/categories/photos', {});
        show({ photos: 'list' });
        radio('List').focus();
        await pressing(() => fireEvent.keyDown(radio('List'), { key: 'ArrowLeft' }));

        expect(checked()).toEqual(['Cards']);
        expect(patches()).toEqual([{ path: '/api/categories/photos', body: { layout: 'cards' } }]);
    });

    test('pressing the checked layout on a page that uses its parent\'s keeps it as the page\'s own', async () => {
        api.answer('PATCH', '/api/categories/photos', {});
        show({ allItems: 'cards' });
        await pressing(() => fireEvent.click(radio('Cards')));

        expect(patches()).toEqual([{ path: '/api/categories/photos', body: { layout: 'cards' } }]);
        expect(checked()).toEqual(['Cards']);
        expect(screen.getByRole('radiogroup', { name: 'Layout' }).getAttribute('title')).toBe('Photos layout: Cards');
    });

    test('pressing the checked layout on a page that owns it does nothing', async () => {
        show({ photos: 'media' });
        await pressing(() => fireEvent.click(radio('Media')));

        expect(patches()).toEqual([]);
        expect(feedback?.getState().queue.shown ?? null).toBeNull();
    });

    test('a long page name is described in full', () => {
        show({ photos: 'media', name: LONG_NAME });

        expect(screen.getByRole('radiogroup', { name: 'Layout', description: `${LONG_NAME} layout: Media` })).toBeTruthy();
    });

    test('Undo in the toast puts focus back on the layout that came back', async () => {
        api.answer('PATCH', '/api/categories/photos', {}, {});
        show({ photos: 'media' });
        await pressing(() => fireEvent.click(radio('Cards')));
        // The toast's Undo had focus, and went with the toast.
        radio('Cards').blur();
        await pressing(() => feedback?.getState().queue.shown?.onUndo?.());

        expect(checked()).toEqual(['Media']);
        expect(document.activeElement === radio('Media')).toBe(true);
    });

    test('a refused save puts focus on the layout that came back, the group\'s one tab stop', async () => {
        api.answer('PATCH', '/api/categories/photos', { networkError: true, held: true });
        show({ photos: 'media' });
        radio('Media').focus();
        await pressing(() => fireEvent.keyDown(radio('Media'), { key: 'ArrowRight' }));
        await act(async () => api.release());

        await waitFor(() => expect(checked()).toEqual(['Media']));
        await waitFor(() => expect(document.activeElement === radio('Media')).toBe(true));
        expect(radio('Media').tabIndex).toBe(0);
    });

    test('a refused save leaves focus that went elsewhere where it is', async () => {
        api.answer('PATCH', '/api/categories/photos', { networkError: true, held: true });
        show({ photos: 'media' });
        radio('Media').focus();
        await pressing(() => fireEvent.keyDown(radio('Media'), { key: 'ArrowRight' }));

        const elsewhere = document.createElement('button');

        document.body.append(elsewhere);
        elsewhere.focus();
        await act(async () => api.release());

        await waitFor(() => expect(checked()).toEqual(['Media']));
        expect(document.activeElement === elsewhere).toBe(true);
        elsewhere.remove();
    });

    test('Undo by shortcut while focus is on the switcher moves it to the layout that came back', async () => {
        api.answer('PATCH', '/api/categories/photos', {}, {});
        show({ photos: 'media' });
        radio('Media').focus();
        await pressing(() => fireEvent.keyDown(radio('Media'), { key: 'ArrowRight' }));
        await pressing(() => feedback?.getState().queue.shown?.onUndo?.());

        expect(checked()).toEqual(['Media']);
        await waitFor(() => expect(document.activeElement === radio('Media')).toBe(true));
    });
});
