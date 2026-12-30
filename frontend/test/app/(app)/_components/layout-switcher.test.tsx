// LayoutSwitcher: a page's layout as a radio group on its list header, saved through the shell's library; whether the
// layout is the page's own or its parent's is said in its description.

import { withDom } from '../../../helpers/dom';
import type { CategoryListResponse, PageLayout } from '@frontpage/shared';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { useEffect } from 'react';
import { LayoutSwitcher } from '../../../../src/app/(app)/_components/layout-switcher';
import { StartLayoutContext } from '../../../../src/app/(app)/_lib/resolve-layout';
import { FeedbackProvider, useFeedbackStore } from '../../../../src/components/feedback/feedback-store';
import type { ItemScope } from '../../../../src/features/items/items-query';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { CATEGORY_LIST, SharedLibrary, SUBSCRIPTION_LIST, ReaderSourceSession } from '../../../helpers/reader';

withDom();

let api: ApiStub;
let feedback: ReturnType<typeof useFeedbackStore> | undefined;

beforeEach(() => {
    api = stubApi();
});

afterEach(() => api.restore());

const PHOTOS: ItemScope = { kind: 'category', id: 'photos', slug: 'photos' };

const LONG_NAME = 'A Very Long Independent Photography Newsletter Name';

// `startsWith`: a new reader who has picked nothing, on a device whose front page starts with it.
interface Layouts { photos?: PageLayout | null; allItems?: PageLayout; name?: string; startsWith?: PageLayout; scope?: ItemScope }

function Probe() {
    const store = useFeedbackStore();

    useEffect(() => {
        feedback = store;
    });

    return null;
}

// The fixtures plus a Photos category, with the layouts a test starts from.
function show({ photos = null, allItems = 'list', name = 'Photos', startsWith, scope = PHOTOS }: Layouts = {}) {
    const categories: CategoryListResponse = {
        ...CATEGORY_LIST,
        categories: [...CATEGORY_LIST.categories, { id: 'photos', slug: 'photos', name, color: null, position: 2, pinPosition: null, layout: photos, unread: 0 }],
    };
    const preferences = { preferences: { layout: allItems, uncategorizedLayout: null, isLayoutPicked: !startsWith, seen: [] } };

    return render(
        <ReaderSourceSession lists={{ categories, subscriptions: SUBSCRIPTION_LIST, preferences }}>
            <StartLayoutContext value={startsWith ?? 'list'}>
                <FeedbackProvider>
                    <SharedLibrary>
                        <Probe />
                        <LayoutSwitcher scope={scope} />
                    </SharedLibrary>
                </FeedbackProvider>
            </StartLayoutContext>
        </ReaderSourceSession>,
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

        const group = screen.getByRole('radiogroup', { name: 'Layout', description: 'Uses Front Page’s layout (Cards)' });

        expect(group.getAttribute('title')).toBe('Uses Front Page’s layout (Cards)');
        expect(checked()).toEqual(['Cards']);
        expect(screen.getByText('from Front Page').getAttribute('aria-hidden')).toBe('true');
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

    // Alt+← is the browser's Back, ⌘← on a Mac.
    test.each(['altKey', 'ctrlKey', 'metaKey'])('an arrow with %s is left to the browser', (key) => {
        show({ photos: 'media' });

        expect(fireEvent.keyDown(radio('Media'), { key: 'ArrowLeft', [key]: true })).toBe(true);
        expect(api.requests).toEqual([]);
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
        // The line beside the group says what happened, in place of "from All Items".
        expect(screen.queryByText('from Front Page')).toBeNull();
        expect(screen.getByText('Kept for this page').getAttribute('aria-hidden')).toBe('true');
    });

    test('pressing the checked layout on a page that owns it does nothing', async () => {
        show({ photos: 'media' });
        await pressing(() => fireEvent.click(radio('Media')));

        expect(patches()).toEqual([]);
        expect(feedback?.getState().queue.shown ?? null).toBeNull();
    });

    test('a new reader on a phone: a category follows Front Page\'s Media', () => {
        show({ startsWith: 'media' });

        expect(checked()).toEqual(['Media']);
        expect(screen.getByRole('radiogroup', { name: 'Layout', description: 'Uses Front Page’s layout (Media)' })).toBeTruthy();
    });

    // Until then it is only where they start, and their phone starts elsewhere.
    test('a new reader pressing the List that Front Page starts with picks it', async () => {
        api.answer('PATCH', '/api/preferences', {});
        show({ startsWith: 'list', scope: { kind: 'all' } });
        await pressing(() => fireEvent.click(radio('List')));

        expect(patches()).toEqual([{ path: '/api/preferences', body: { layout: 'list' } }]);
        expect(checked()).toEqual(['List']);
        expect(screen.queryByText('Kept for this page')).toBeNull();
    });

    test('once Front Page has a picked layout, pressing it again does nothing', async () => {
        show({ allItems: 'list', scope: { kind: 'all' } });
        await pressing(() => fireEvent.click(radio('List')));

        expect(patches()).toEqual([]);
    });

    test('a long page name is described in full', () => {
        show({ photos: 'media', name: LONG_NAME });

        expect(screen.getByRole('radiogroup', { name: 'Layout', description: `${LONG_NAME} layout: Media` })).toBeTruthy();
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
});
