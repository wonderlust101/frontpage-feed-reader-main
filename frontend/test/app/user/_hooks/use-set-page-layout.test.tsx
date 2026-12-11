// Setting a page's layout as the shell does: shown at once, one save per page in flight, Undo back to the page's own
// layout from before the burst, and back to the saved layout when the save fails.

import { withDom } from '../../../helpers/dom';
import { act, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, type Mock } from 'bun:test';
import type { ItemScope } from '../../../../src/features/items/items-query';
import { PREFERENCES_KEY, SUBSCRIPTIONS_KEY } from '../../../../src/lib/query/keys';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { trackNavigations } from '../../../helpers/navigation';
import { categoryLayout, nextFrame, press, recordAnchors, render, showList, toast, undo } from '../../../helpers/page-layout';
import { CATEGORY_LIST, SUBSCRIPTION_LIST } from '../../../helpers/reader';

// What a failed save adds after where the page went back to: these requests get no answer.
const NO_ANSWER = "Frontpage isn't answering right now. Try again in a few minutes.";

withDom();

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
    trackNavigations();
});

afterEach(() => {
    api.restore();
});

const PHOTOS: ItemScope = { kind: 'category', id: 'photos' };

const DESIGN: ItemScope = { kind: 'category', id: 'design' };

const GONE_CATEGORY = { status: 404, body: { error: { code: 'category_not_found', message: 'Category not found', retryable: false } } };

function patches() {
    return api.requests.filter((request) => request.method === 'PATCH').map(({ path, body }) => ({ path, body }));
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
    test('shows the layout before the server answers, then says so with Undo', async () => {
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
        expect(toast(result)).toMatchObject({ tone: 'done', lead: 'Photos', message: 'now shows Cards.' });
        expect(toast(result)?.onUndo).toBeDefined();
    });

    test('on All items, the toast names the layout and the categories and feeds that follow it', async () => {
        api.answer('PATCH', '/api/preferences', {});

        const { result } = render();

        expect(await press(result, { kind: 'all' }, 'cards')).toBe(true);

        expect(patches()).toEqual([{ path: '/api/preferences', body: { layout: 'cards' } }]);
        expect(result.current.client.getQueryData(PREFERENCES_KEY)).toEqual({ preferences: { layout: 'cards', uncategorizedLayout: null } });
        expect(toast(result)).toMatchObject({ lead: 'All items', message: 'now shows Cards, and so do 4 categories and 3 feeds.' });
    });

    test('Undo sends the page\'s own layout from before and shows it', async () => {
        api.answer('PATCH', '/api/categories/photos', {}, {});

        const { result } = render({ photos: 'media' });

        await press(result, PHOTOS, 'cards');
        await undo(result);

        await waitFor(() => expect(patches()).toHaveLength(2));
        expect(patches()[1]).toEqual({ path: '/api/categories/photos', body: { layout: 'media' } });
        expect(categoryLayout(result.current.client, 'photos')).toBe('media');
        expect(toast(result)).toBeNull();
    });

    test('Undo on a page that used its parent\'s layout sends null', async () => {
        api.answer('PATCH', '/api/categories/photos', {}, {});

        const { result } = render();

        await press(result, PHOTOS, 'cards');
        await undo(result);

        await waitFor(() => expect(patches()).toHaveLength(2));
        expect(patches()[1]?.body).toEqual({ layout: null });
        expect(categoryLayout(result.current.client, 'photos')).toBeNull();
    });

    test('rapid presses keep one save in flight, send the last, and one Undo goes back past them all', async () => {
        api.answer('PATCH', '/api/categories/photos', { held: true }, { held: true }, {});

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
        expect(toast(result)?.message).toBe('now shows Cards.');

        await undo(result);

        await waitFor(() => expect(patches()).toHaveLength(3));
        expect(patches()[2]?.body).toEqual({ layout: null });
        expect(categoryLayout(result.current.client, 'photos')).toBeNull();
    });

    test('a press on another page takes the toast: Undo puts back only that page', async () => {
        api.answer('PATCH', '/api/categories/photos', {});
        api.answer('PATCH', '/api/categories/design', {}, {});

        const { result } = render();

        await press(result, PHOTOS, 'cards');
        await press(result, DESIGN, 'media');

        expect(toast(result)).toMatchObject({ lead: 'Design', message: 'now shows Media, and so do 2 of its feeds.' });

        await undo(result);

        await waitFor(() => expect(patches()).toHaveLength(3));
        expect(patches()[2]).toEqual({ path: '/api/categories/design', body: { layout: null } });
        expect(categoryLayout(result.current.client, 'design')).toBeNull();
        expect(categoryLayout(result.current.client, 'photos')).toBe('cards');
    });

    test('a failed save goes back to the saved layout, takes Undo away and offers Try again', async () => {
        api.answer('PATCH', '/api/categories/photos', { networkError: true }, {});

        const { result } = render({ photos: 'media' });
        const refocus = () => {};

        expect(await press(result, PHOTOS, 'cards', refocus)).toBe(false);

        expect(categoryLayout(result.current.client, 'photos')).toBe('media');
        expect(toast(result)).toMatchObject({ tone: 'error', lead: 'Layout not saved', message: `Back to Media. ${NO_ANSWER}`, refocus });
        expect(toast(result)?.onUndo).toBeUndefined();
        expect(result.current.feedback.getState().queue.queued).toBeNull();

        await act(async () => toast(result)?.onRetry?.());

        await waitFor(() => expect(patches()).toHaveLength(2));
        expect(patches()[1]?.body).toEqual({ layout: 'cards' });
        expect(categoryLayout(result.current.client, 'photos')).toBe('cards');
    });

    test('a failed Undo save goes back to the layout it undid and says so, not that the page is back', async () => {
        api.answer('PATCH', '/api/categories/photos', {}, { networkError: true });

        const { result } = render({ photos: 'media' });

        await press(result, PHOTOS, 'cards');
        await undo(result);

        await waitFor(() => expect(toast(result)).toMatchObject({ tone: 'error', lead: 'Layout not saved', message: `Back to Cards. ${NO_ANSWER}` }));
        expect(patches().map((patch) => patch.body)).toEqual([{ layout: 'cards' }, { layout: 'media' }]);
        expect(categoryLayout(result.current.client, 'photos')).toBe('cards');
        expect(result.current.feedback.getState().said.message).not.toStartWith('Photos back to');
    });

    test('a category deleted elsewhere: says so, offers no Try again, and reloads the lists', async () => {
        api.answer('PATCH', '/api/categories/photos', GONE_CATEGORY);
        // Held, so the page's own revert shows before the reloaded lists (which have no Photos) replace it.
        api.answer('GET', '/api/categories', { held: true, body: CATEGORY_LIST });
        api.answer('GET', '/api/subscriptions', { held: true, body: SUBSCRIPTION_LIST });

        const { result } = render();

        expect(await press(result, PHOTOS, 'cards')).toBe(false);

        expect(categoryLayout(result.current.client, 'photos')).toBeNull();
        expect(toast(result)).toMatchObject({ lead: 'Layout not saved', message: 'That category no longer exists.' });
        expect(toast(result)?.onRetry).toBeUndefined();
        await answerHeld(undefined);
        await waitFor(() => expect(api.requests.filter((request) => request.method === 'GET').map((request) => request.path).sort()).toEqual(['/api/categories', '/api/subscriptions']));
    });

    test('a feed unfollowed elsewhere: says so, offers no Try again, and reloads the lists', async () => {
        api.answer('PATCH', '/api/subscriptions/s-css', { status: 404, body: { error: { code: 'subscription_not_found', message: 'Subscription not found', retryable: false } } });
        api.answer('GET', '/api/categories', { body: CATEGORY_LIST });
        api.answer('GET', '/api/subscriptions', { body: SUBSCRIPTION_LIST });

        const { result } = render();

        expect(await press(result, { kind: 'feed', id: 'f-css' }, 'media')).toBe(false);

        expect(toast(result)).toMatchObject({ lead: 'Layout not saved', message: 'You no longer follow that feed.' });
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
        expect(toast(result)).toMatchObject({ lead: 'Photos', message: "now shows All items' layout (Cards)." });
    });

    test('Uncategorized saves to the preferences, where "Same as All items" is null', async () => {
        api.answer('PATCH', '/api/preferences', {});

        const { result } = render({ uncategorized: 'media' });

        await press(result, { kind: 'category', id: 'uncategorized' }, null);

        expect(patches()).toEqual([{ path: '/api/preferences', body: { uncategorizedLayout: null } }]);
        expect(result.current.client.getQueryData(PREFERENCES_KEY)).toEqual({ preferences: { layout: 'list', uncategorizedLayout: null } });
        expect(toast(result)).toMatchObject({ lead: 'Uncategorized', message: "now shows All items' layout (List), and so does 1 of its feeds." });
    });
});

describe('setPageLayout and focus', () => {
    test('Undo pressed in the toast sends focus where the press came from, and says what came back', async () => {
        api.answer('PATCH', '/api/categories/photos', {}, {});

        const { result } = render({ photos: 'media' });
        const refocused: string[] = [];
        const refocus = () => void refocused.push('switcher');

        await press(result, PHOTOS, 'cards', refocus);

        expect(toast(result)?.refocus).toBe(refocus);

        // The toast is gone from under focus, which is on the page's body now.
        await undo(result);

        expect(refocused).toEqual(['switcher']);
        await waitFor(() => expect(result.current.feedback.getState().said.message).toBe('Photos back to Media.'));
    });

    test('Undo by shortcut from elsewhere on the page leaves focus there', async () => {
        api.answer('PATCH', '/api/categories/photos', {}, {});

        const { result } = render({ photos: 'media' });
        const refocused: string[] = [];
        const elsewhere = document.createElement('button');

        await press(result, PHOTOS, 'cards', () => void refocused.push('switcher'));
        document.body.append(elsewhere);
        elsewhere.focus();
        await undo(result);

        expect(refocused).toEqual([]);
        elsewhere.remove();
    });
});

describe('setPageLayout save races', () => {
    test('Undo while the first save is on its way: the save after it sends the layout from before', async () => {
        api.answer('PATCH', '/api/categories/photos', { held: true }, {});

        const { result } = render({ photos: 'media' });
        let saving: Promise<boolean> | undefined;

        await act(async () => {
            saving = result.current.library.setPageLayout(PHOTOS, 'cards');
        });
        await undo(result);

        expect(categoryLayout(result.current.client, 'photos')).toBe('media');
        expect(patches()).toHaveLength(1);
        expect(await answerHeld(saving)).toBe(true);
        expect(patches().map((patch) => patch.body)).toEqual([{ layout: 'cards' }, { layout: 'media' }]);
        expect(categoryLayout(result.current.client, 'photos')).toBe('media');
    });

    test('a press on another page while one saves: the first still sends its last layout, and Undo puts back only the second', async () => {
        api.answer('PATCH', '/api/categories/photos', { held: true }, {});
        api.answer('PATCH', '/api/categories/design', {}, {});

        const { result } = render();
        let photos: Promise<boolean> | undefined;

        await act(async () => {
            void result.current.library.setPageLayout(PHOTOS, 'list');
            photos = result.current.library.setPageLayout(PHOTOS, 'media');
        });
        await press(result, DESIGN, 'cards');
        await undo(result);
        await answerHeld(photos);

        expect(patches()).toEqual([
            { path: '/api/categories/photos', body: { layout: 'list' } },
            { path: '/api/categories/design', body: { layout: 'cards' } },
            { path: '/api/categories/design', body: { layout: null } },
            { path: '/api/categories/photos', body: { layout: 'media' } },
        ]);
        expect(categoryLayout(result.current.client, 'photos')).toBe('media');
        expect(categoryLayout(result.current.client, 'design')).toBeNull();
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

    test("a failure on one page leaves another page's Undo waiting behind the error", async () => {
        api.answer('PATCH', '/api/categories/photos', { held: true, networkError: true });
        api.answer('PATCH', '/api/categories/design', {});

        const { result } = render();
        let photos: Promise<boolean> | undefined;

        await act(async () => {
            photos = result.current.library.setPageLayout(PHOTOS, 'cards');
        });
        await press(result, DESIGN, 'media');

        expect(await answerHeld(photos)).toBe(false);
        expect(toast(result)).toMatchObject({ tone: 'error', message: `Back to List. ${NO_ANSWER}` });
        expect(result.current.feedback.getState().queue.queued).toMatchObject({ lead: 'Design', message: 'now shows Media, and so do 2 of its feeds.' });
    });
});

describe('setPageLayout keeps the reader\'s place', () => {
    let rects: Mock<Element['getBoundingClientRect']> | undefined;

    afterEach(() => {
        rects?.mockRestore();
        document.body.innerHTML = '';
        history.replaceState(null, '', '/user');
    });

    test('a press anchors the row at the top of the list on screen, before the layout changes', async () => {
        api.answer('PATCH', '/api/categories/photos', {});
        rects = showList('/user/c/photos');

        const { result } = render();
        const { taken, unsubscribe } = recordAnchors(result);

        await press(result, PHOTOS, 'media');
        unsubscribe();

        // Photos' own layout was still its old one (null, as All items') when the anchor was taken.
        expect(taken).toEqual([{ anchor: { itemId: 'a1', top: 130, focusedId: null, atTop: true }, photos: null, design: null }]);
        expect(categoryLayout(result.current.client, 'photos')).toBe('media');
    });

    test('a failed save anchors the list again before the page goes back to its saved layout', async () => {
        api.answer('PATCH', '/api/categories/photos', { networkError: true });
        rects = showList('/user/c/photos');

        const { result } = render();
        const { taken, unsubscribe } = recordAnchors(result);

        expect(await press(result, PHOTOS, 'media')).toBe(false);
        unsubscribe();

        // The press's anchor, then the revert's, taken while Photos still showed Media.
        expect(taken.map(({ photos }) => photos)).toEqual([null, 'media']);
        expect(taken[1]?.anchor).toEqual({ itemId: 'a1', top: 130, focusedId: null, atTop: true });
        expect(categoryLayout(result.current.client, 'photos')).toBeNull();
    });

    test('an Undo for a category pressed on a feed that follows it anchors that feed\'s list, which redraws too', async () => {
        api.answer('PATCH', '/api/categories/design', {}, {});
        rects = showList('/user/c/design');

        const { result } = render();

        await press(result, DESIGN, 'media');
        await nextFrame();
        // The reader moved on to CSS-Tricks, in Design, before pressing Undo.
        history.replaceState(null, '', '/user/f/f-css');

        const { taken, unsubscribe } = recordAnchors(result);

        await undo(result);
        unsubscribe();

        expect(taken).toEqual([{ anchor: { itemId: 'a1', top: 130, focusedId: null, atTop: true }, photos: null, design: 'media' }]);
    });

    test('a press that redraws nothing leaves no anchor behind a frame later', async () => {
        api.answer('PATCH', '/api/categories/photos', {});
        rects = showList('/user/c/photos');

        const { result } = render({ photos: 'list' });

        // "Same as All items (List)": the page still shows List, so no list takes the anchor.
        await press(result, PHOTOS, null);
        await nextFrame();

        expect(result.current.nav.getState().layoutAnchor).toBeNull();
    });
});
