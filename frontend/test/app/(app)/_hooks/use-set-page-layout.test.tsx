// Setting a page's layout as the shell does: shown at once and said with no toast, one save per page in flight, and back
// to the saved layout when the save fails.

import { withDom } from '../../../helpers/dom';
import type { SubscriptionListResponse } from '@frontpage/shared';
import type { QueryClient } from '@tanstack/react-query';
import { act, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, type Mock } from 'bun:test';
import { readLayoutSources, resolveLayout } from '../../../../src/app/(app)/_lib/resolve-layout';
import type { ItemScope } from '../../../../src/features/items/items-query';
import { PREFERENCES_KEY, SUBSCRIPTIONS_KEY } from '../../../../src/lib/query/keys';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { trackNavigations } from '../../../helpers/navigation';
import { categoryLayout, nextFrame, press, recordAnchors, render, said, showList, toast } from '../../../helpers/page-layout';
import { CATEGORY_LIST, SUBSCRIPTION_LIST } from '../../../helpers/reader';

// What a failed save adds after where the page went back to: these requests get no answer.
const NO_ANSWER = 'Frontpage isn’t answering right now. Try again in a few minutes.';

withDom();

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
    trackNavigations();
});

afterEach(() => {
    api.restore();
});

const PHOTOS: ItemScope = { kind: 'category', id: 'photos', slug: 'photos' };

const DESIGN: ItemScope = { kind: 'category', id: 'design', slug: 'design' };

const GONE_CATEGORY = { status: 404, body: { error: { code: 'category_not_found', message: 'Category Not Found', retryable: false } } };

function patches() {
    return api.requests.filter((request) => request.method === 'PATCH').map(({ path, body }) => ({ path, body }));
}

// As a phone shows it.
function frontPageLayout(client: QueryClient) {
    return resolveLayout({ kind: 'all' }, readLayoutSources(client, 'media')).layout;
}

// Lets the held requests answer, then waits for `saving` to settle, all inside act.
async function answerHeld(saving: Promise<boolean> | undefined): Promise<boolean | undefined> {
    let saved: boolean | undefined;

    await act(async () => {
        api.release();
        saved = await saving;
        await new Promise((resolve) => setTimeout(resolve, 0));
    });

    return saved;
}

describe('setPageLayout', () => {
    test('shows the layout before the server answers and says so, with no toast', async () => {
        api.answer('PATCH', '/api/categories/photos', { held: true });

        const { result } = render();
        let saving: Promise<boolean> | undefined;

        await act(async () => {
            saving = result.current.library.setPageLayout(PHOTOS, 'cards');
        });

        // The request is still held.
        expect(categoryLayout(result.current.client, 'photos')).toBe('cards');
        expect(patches()).toEqual([{ path: '/api/categories/photos', body: { layout: 'cards' } }]);

        await act(async () => api.release());

        expect(await saving).toBe(true);
        expect(said(result)).toBe('Photos now shows Cards.');
        expect(toast(result)).toBeNull();
    });

    test('on All Items, it names the layout and the categories and feeds that follow it', async () => {
        api.answer('PATCH', '/api/preferences', {});

        const { result } = render();

        expect(await press(result, { kind: 'all' }, 'cards')).toBe(true);

        expect(patches()).toEqual([{ path: '/api/preferences', body: { layout: 'cards' } }]);
        expect(result.current.client.getQueryData(PREFERENCES_KEY)).toEqual({ preferences: { layout: 'cards', uncategorizedLayout: null, isLayoutPicked: true, seen: [] } });
        expect(said(result)).toBe('Front Page now shows Cards, and so do 4 categories and 3 feeds.');
    });

    test('rapid presses keep one save in flight and send the last', async () => {
        api.answer('PATCH', '/api/categories/photos', { held: true }, { held: true });

        // Inheriting, so a snapshot taken per press (Media before Cards) would differ from the burst's (null).
        const { result } = render();
        const saves: Promise<boolean>[] = [];

        await act(async () => {
            saves.push(result.current.library.setPageLayout(PHOTOS, 'list'));
            saves.push(result.current.library.setPageLayout(PHOTOS, 'media'));
            saves.push(result.current.library.setPageLayout(PHOTOS, 'cards'));
        });

        expect(categoryLayout(result.current.client, 'photos')).toBe('cards');
        expect(patches()).toHaveLength(1);

        await act(async () => api.release());
        await waitFor(() => expect(patches()).toHaveLength(2));
        await act(async () => api.release());

        expect(await Promise.all(saves)).toEqual([true, true, true]);
        expect(patches().map((patch) => patch.body)).toEqual([{ layout: 'list' }, { layout: 'cards' }]);
        expect(said(result)).toBe('Photos now shows Cards.');
    });

    test('a failed save goes back to the saved layout and offers Try again', async () => {
        api.answer('PATCH', '/api/categories/photos', { networkError: true }, {});

        const { result } = render({ photos: 'media' });
        const refocus = () => {};

        expect(await press(result, PHOTOS, 'cards', refocus)).toBe(false);

        expect(categoryLayout(result.current.client, 'photos')).toBe('media');
        expect(toast(result)).toMatchObject({ tone: 'error', lead: 'Layout not saved', message: `Back to Media. ${NO_ANSWER}`, refocus });

        await act(async () => toast(result)?.onRetry?.());

        await waitFor(() => expect(patches()).toHaveLength(2));
        expect(patches()[1]?.body).toEqual({ layout: 'cards' });
        expect(categoryLayout(result.current.client, 'photos')).toBe('cards');
    });

    test('a category deleted elsewhere: says so, offers no Try again, and reloads the lists', async () => {
        api.answer('PATCH', '/api/categories/photos', GONE_CATEGORY);
        // Held, so the page's own revert shows before the reloaded lists (which have no Photos) replace it.
        api.answer('GET', '/api/categories', { held: true, body: CATEGORY_LIST });
        api.answer('GET', '/api/subscriptions', { held: true, body: SUBSCRIPTION_LIST });

        const { result } = render();

        expect(await press(result, PHOTOS, 'cards')).toBe(false);

        expect(categoryLayout(result.current.client, 'photos')).toBeNull();
        expect(toast(result)).toMatchObject({ lead: 'Layout not saved', message: 'That category doesn’t exist anymore.' });
        expect(toast(result)?.onRetry).toBeUndefined();
        await answerHeld(undefined);
        await waitFor(() => expect(api.requests.filter((request) => request.method === 'GET').map((request) => request.path).sort()).toEqual(['/api/categories', '/api/subscriptions']));
    });

    test('a feed unfollowed elsewhere: says so, offers no Try again, and reloads the lists', async () => {
        api.answer('PATCH', '/api/subscriptions/s-css', { status: 404, body: { error: { code: 'subscription_not_found', message: 'Subscription not found', retryable: false } } });
        api.answer('GET', '/api/categories', { body: CATEGORY_LIST });
        api.answer('GET', '/api/subscriptions', { body: SUBSCRIPTION_LIST });

        const { result } = render();

        expect(await press(result, { kind: 'feed', id: 'f-css', slug: 'f-css' }, 'media')).toBe(false);

        expect(toast(result)).toMatchObject({ lead: 'Layout not saved', message: 'You don’t follow that feed anymore.' });
        expect(toast(result)?.onRetry).toBeUndefined();
        expect(result.current.client.getQueryData<typeof SUBSCRIPTION_LIST>(SUBSCRIPTIONS_KEY)?.subscriptions[0]?.layout).toBeNull();
        await waitFor(() => expect(api.requests.filter((request) => request.method === 'GET').map((request) => request.path).sort()).toEqual(['/api/categories', '/api/subscriptions']));
    });

    test('"Same as" sends null and names the parent\'s layout', async () => {
        api.answer('PATCH', '/api/categories/photos', {});

        const { result } = render({ photos: 'media', allItems: 'cards' });

        await press(result, PHOTOS, null);

        expect(patches()).toEqual([{ path: '/api/categories/photos', body: { layout: null } }]);
        expect(categoryLayout(result.current.client, 'photos')).toBeNull();
        expect(said(result)).toBe('Photos now shows Front Page’s layout (Cards).');
    });

    test('Uncategorized saves to the preferences, where "Same as All Items" is null', async () => {
        api.answer('PATCH', '/api/preferences', {});

        const { result } = render({ uncategorized: 'media' });

        await press(result, { kind: 'category', id: 'uncategorized', slug: 'uncategorized' }, null);

        expect(patches()).toEqual([{ path: '/api/preferences', body: { uncategorizedLayout: null } }]);
        expect(result.current.client.getQueryData(PREFERENCES_KEY)).toEqual({ preferences: { layout: 'list', uncategorizedLayout: null, isLayoutPicked: true, seen: [] } });
        expect(said(result)).toBe('Uncategorized now shows Front Page’s layout (List), and so does 1 of its feeds.');
    });
});

describe('setPageLayout for a new reader on a phone, whose front page starts with Media', () => {
    test('List, once picked, is saved and shown', async () => {
        api.answer('PATCH', '/api/preferences', {});

        const { result } = render({ startsWith: 'media' });

        expect(await press(result, { kind: 'all' }, 'list')).toBe(true);

        expect(patches()).toEqual([{ path: '/api/preferences', body: { layout: 'list' } }]);
        expect(frontPageLayout(result.current.client)).toBe('list');
        expect(said(result)).toBe('Front Page now shows List, and so do 4 categories and 3 feeds.');
    });

    test('a refused pick goes back to Media, and says so', async () => {
        api.answer('PATCH', '/api/preferences', { networkError: true });

        const { result } = render({ startsWith: 'media' });

        expect(await press(result, { kind: 'all' }, 'cards')).toBe(false);

        expect(frontPageLayout(result.current.client)).toBe('media');
        expect(toast(result)).toMatchObject({ lead: 'Layout not saved', message: `Back to Media. ${NO_ANSWER}` });
        // Still nothing picked, so a computer starts with List.
        expect(result.current.client.getQueryData(PREFERENCES_KEY)).toEqual({ preferences: { layout: 'list', uncategorizedLayout: null, isLayoutPicked: false, seen: [] } });
    });

    test('a pick that was saved stays picked when the next one is refused', async () => {
        api.answer('PATCH', '/api/preferences', {}, { networkError: true });

        const { result } = render({ startsWith: 'media' });

        await press(result, { kind: 'all' }, 'cards');
        await press(result, { kind: 'all' }, 'list');

        expect(result.current.client.getQueryData(PREFERENCES_KEY)).toEqual({ preferences: { layout: 'cards', uncategorizedLayout: null, isLayoutPicked: true, seen: [] } });
    });

    test('"Same as" names Media', async () => {
        api.answer('PATCH', '/api/categories/photos', {});

        const { result } = render({ photos: 'cards', startsWith: 'media' });

        await press(result, PHOTOS, null);

        expect(said(result)).toBe('Photos now shows Front Page’s layout (Media).');
    });
});

describe('setPageLayout save races', () => {
    test('a press on another page while one saves: the first still sends its last layout', async () => {
        api.answer('PATCH', '/api/categories/photos', { held: true }, {});
        api.answer('PATCH', '/api/categories/design', {});

        const { result } = render();
        let photos: Promise<boolean> | undefined;

        await act(async () => {
            void result.current.library.setPageLayout(PHOTOS, 'list');
            photos = result.current.library.setPageLayout(PHOTOS, 'media');
        });
        await press(result, DESIGN, 'cards');
        await answerHeld(photos);

        expect(patches()).toEqual([
            { path: '/api/categories/photos', body: { layout: 'list' } },
            { path: '/api/categories/design', body: { layout: 'cards' } },
            { path: '/api/categories/photos', body: { layout: 'media' } },
        ]);
        expect(categoryLayout(result.current.client, 'photos')).toBe('media');
        expect(categoryLayout(result.current.client, 'design')).toBe('cards');
    });

    test('the first save kept, the one after refused: the page goes back to the first, not to before the presses', async () => {
        api.answer('PATCH', '/api/categories/photos', { held: true }, { networkError: true });

        const { result } = render({ photos: 'media' });
        let saving: Promise<boolean> | undefined;

        await act(async () => {
            void result.current.library.setPageLayout(PHOTOS, 'list');
            saving = result.current.library.setPageLayout(PHOTOS, 'cards');
        });

        expect(await answerHeld(saving)).toBe(false);
        expect(patches().map((patch) => patch.body)).toEqual([{ layout: 'list' }, { layout: 'cards' }]);
        expect(categoryLayout(result.current.client, 'photos')).toBe('list');
        expect(toast(result)).toMatchObject({ lead: 'Layout not saved', message: `Back to List. ${NO_ANSWER}` });
    });
});

describe('setPageLayout keeps the reader\'s place', () => {
    let rects: Mock<Element['getBoundingClientRect']> | undefined;

    afterEach(() => {
        rects?.mockRestore();
        document.body.innerHTML = '';
        history.replaceState(null, '', '/all');
    });

    test('a press anchors the row at the top of the list on screen, before the layout changes', async () => {
        api.answer('PATCH', '/api/categories/photos', {});
        rects = showList('/category/photos');

        const { result } = render();
        const { taken, unsubscribe } = recordAnchors(result);

        await press(result, PHOTOS, 'media');
        unsubscribe();

        // Photos' own layout was still its old one (null, as All Items') when the anchor was taken.
        expect(taken).toEqual([{ anchor: { shortId: 'a1', top: 130, focusedId: null, atTop: true }, photos: null, design: null }]);
        expect(categoryLayout(result.current.client, 'photos')).toBe('media');
    });

    test('a failed save anchors the list again before the page goes back to its saved layout', async () => {
        api.answer('PATCH', '/api/categories/photos', { networkError: true });
        rects = showList('/category/photos');

        const { result } = render();
        const { taken, unsubscribe } = recordAnchors(result);

        expect(await press(result, PHOTOS, 'media')).toBe(false);
        unsubscribe();

        // The press's anchor, then the revert's, taken while Photos still showed Media.
        expect(taken.map(({ photos }) => photos)).toEqual([null, 'media']);
        expect(taken[1]?.anchor).toEqual({ shortId: 'a1', top: 130, focusedId: null, atTop: true });
        expect(categoryLayout(result.current.client, 'photos')).toBeNull();
    });

    test('a press that redraws nothing leaves no anchor behind a frame later', async () => {
        api.answer('PATCH', '/api/categories/photos', {});
        rects = showList('/category/photos');

        const { result } = render({ photos: 'list' });

        // "Same as All Items (List)": the page still shows List, so no list takes the anchor.
        await press(result, PHOTOS, null);
        await nextFrame();

        expect(result.current.nav.getState().layoutAnchor).toBeNull();
    });
});

describe('setPageLayouts', () => {
    test('those that fail go back, are counted, and Try Again saves only them', async () => {
        api.answer('PATCH', '/api/categories/photos', { networkError: true }, {});
        api.answer('PATCH', '/api/categories/design', {});

        const { result } = render({ photos: 'media' });

        await act(async () => result.current.library.setPageLayouts([DESIGN, PHOTOS], 'cards', '2 pages now show Cards.'));
        expect(said(result)).toBe('2 pages now show Cards.');
        expect(categoryLayout(result.current.client, 'design')).toBe('cards');
        expect(categoryLayout(result.current.client, 'photos')).toBe('media');
        expect(toast(result)).toMatchObject({ tone: 'error', lead: 'Layout not saved', message: `1 page is back on its layout. ${NO_ANSWER}` });

        const before = patches().length;

        await act(async () => toast(result)?.onRetry?.());
        await waitFor(() => expect(categoryLayout(result.current.client, 'photos')).toBe('cards'));
        expect(patches().slice(before)).toEqual([{ path: '/api/categories/photos', body: { layout: 'cards' } }]);
    });

    describe('of feeds', () => {
        const CSS: ItemScope = { kind: 'feed', id: 'f-css', slug: 'css-tricks' };
        const UX: ItemScope = { kind: 'feed', id: 'f-ux', slug: 'ux-collective' };
        const layouts = (client: QueryClient) => client.getQueryData<SubscriptionListResponse>(SUBSCRIPTIONS_KEY)!.subscriptions.map((feed) => feed.layout);
        const sent = () => api.requests.filter(({ method }) => method !== 'GET').map(({ method, path, body }) => ({ method, path, body }));

        test('one request saves them all, and they show it before the answer', async () => {
            api.answer('PUT', '/api/subscriptions/layout', { held: true, body: { updated: ['s-css', 's-ux'] } });

            const { result } = render();

            await act(async () => void result.current.library.setPageLayouts([CSS, UX], 'cards', '2 pages now show Cards.'));
            expect(layouts(result.current.client)).toEqual(['cards', 'cards', null]);

            await act(async () => api.release());
            expect(sent()).toEqual([{ method: 'PUT', path: '/api/subscriptions/layout', body: { ids: ['s-css', 's-ux'], layout: 'cards' } }]);
            expect(layouts(result.current.client)).toEqual(['cards', 'cards', null]);
            expect(toast(result)).toBeNull();
        });

        test('refused, all go back and are counted, and Try Again sends them together again', async () => {
            api.answer('PUT', '/api/subscriptions/layout', { networkError: true }, { body: { updated: ['s-css', 's-ux'] } });

            const { result } = render();

            await act(async () => result.current.library.setPageLayouts([CSS, UX], 'cards', '2 pages now show Cards.'));
            expect(layouts(result.current.client)).toEqual([null, null, null]);
            expect(toast(result)).toMatchObject({ tone: 'error', message: `2 pages are back on their layout. ${NO_ANSWER}` });

            await act(async () => toast(result)?.onRetry?.());
            await waitFor(() => expect(layouts(result.current.client)).toEqual(['cards', 'cards', null]));
            expect(sent()).toHaveLength(2);
        });

        test('one unfollowed elsewhere is named as that, and the others are saved', async () => {
            api.answer('PUT', '/api/subscriptions/layout', { body: { updated: ['s-css'] } });
            api.answer('GET', '/api/categories', { held: true, body: CATEGORY_LIST });
            api.answer('GET', '/api/subscriptions', { held: true, body: SUBSCRIPTION_LIST });

            const { result } = render();

            await act(async () => result.current.library.setPageLayouts([CSS, UX], 'cards', '2 pages now show Cards.'));
            expect(layouts(result.current.client)).toEqual(['cards', null, null]);
            expect(toast(result)?.message).toBe('1 page is back on its layout. You don’t follow that feed anymore.');
        });

        test('one changed again meanwhile is saved by itself after, with what it shows by then', async () => {
            api.answer('PUT', '/api/subscriptions/layout', { held: true, body: { updated: ['s-css', 's-ux'] } });
            api.answer('PATCH', '/api/subscriptions/s-ux', {});

            const { result } = render();

            await act(async () => void result.current.library.setPageLayouts([CSS, UX], 'cards', '2 pages now show Cards.'));
            await act(async () => void result.current.library.setPageLayout(UX, 'media'));
            expect(sent()).toHaveLength(1);

            await act(async () => api.release());
            await waitFor(() => expect(sent().slice(1)).toEqual([{ method: 'PATCH', path: '/api/subscriptions/s-ux', body: { layout: 'media' } }]));
            expect(layouts(result.current.client)).toEqual(['cards', 'media', null]);
        });
    });

    test('a page that is gone is named as that, and the lists are read again', async () => {
        api.answer('PATCH', '/api/categories/photos', GONE_CATEGORY);
        api.answer('PATCH', '/api/categories/design', {});
        api.answer('GET', '/api/categories', { body: CATEGORY_LIST });
        api.answer('GET', '/api/subscriptions', { body: SUBSCRIPTION_LIST });

        const { result } = render({ photos: 'media' });

        await act(async () => result.current.library.setPageLayouts([DESIGN, PHOTOS], 'cards', '2 pages now show Cards.'));

        expect(toast(result)?.message).toBe('1 page is back on its layout. That category doesn’t exist anymore.');
        await waitFor(() => expect(api.requests.filter((request) => request.method === 'GET').map((request) => request.path).sort()).toEqual(['/api/categories', '/api/subscriptions']));
    });
});
