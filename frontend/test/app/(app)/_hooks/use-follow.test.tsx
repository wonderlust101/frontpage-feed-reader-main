// useFollow: one feed's presses against the server's answers. Requests for a feed take turns, the last press wins, and an
// undo takes along the category this visit made.

import '../../../helpers/popover';
import { withDom } from '../../../helpers/dom';
import type { CategoryListResponse, Subscription } from '@frontpage/shared';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import type { ReactNode } from 'react';
import { useFollow } from '../../../../src/app/(app)/_hooks/use-follow';
import { createQueryClient } from '../../../../src/lib/query/client';
import { stubApi, type ApiStub, type StubAnswer } from '../../../helpers/api';
import { navigations, trackNavigations } from '../../../helpers/navigation';
import { announced, CATEGORY_LIST, PREFERENCES, ReaderScreen, shownToast, subscription } from '../../../helpers/reader';

const FOLLOW = '/api/subscriptions/catalogue';
const UNDO = '/api/subscriptions/delete';

const NASA_FEED = { id: 'f-nasa', title: 'NASA' };
const QUANTA_FEED = { id: 'f-quanta', title: 'Quanta' };

const NASA = followedNow('s-nasa', NASA_FEED);
const QUANTA = followedNow('s-quanta', QUANTA_FEED);

const WITH_SCIENCE: CategoryListResponse = {
    ...CATEGORY_LIST,
    categories: [...CATEGORY_LIST.categories, { id: 'science', slug: 'science', name: 'Science', color: 'lilac', position: 2, pinPosition: null, layout: null, unread: 10 }],
};

const SERVER_ERROR = { status: 500, body: { error: { code: 'internal_error', message: '', retryable: true } } };

withDom();

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
    trackNavigations();
    // Read again after every change, like the sidebar's counts.
    api.answer('GET', '/api/categories', ...Array.from({ length: 10 }, () => ({ body: WITH_SCIENCE })));
});

afterEach(() => {
    api.restore();
});

function followedNow(id: string, feed: { id: string; title: string }): Subscription {
    return { ...subscription(id, feed.id, feed.title, 'science'), createdAt: new Date().toISOString() };
}

function followed(entry: Subscription, newCategoryIds: string[] = []): StubAnswer {
    return { body: { subscriptions: [entry], newCategoryIds } };
}

function renderFollows(wrapper: (props: { children: ReactNode }) => ReactNode = ReaderScreen) {
    return renderHook(() => ({ nasa: useFollow(NASA_FEED), quanta: useFollow(QUANTA_FEED) }), { wrapper }).result;
}

// The request leaves a tick after the press; the act waits for it.
async function press(result: ReturnType<typeof renderFollows>, feed: 'nasa' | 'quanta') {
    await act(async () => result.current[feed].press());
}

function writes() {
    return api.requests.filter((request) => request.method === 'POST').map(({ path, body }) => ({ path, body }));
}

describe('a press', () => {
    test('shows at once, and names the category once it is known', async () => {
        api.answer('POST', FOLLOW, { held: true, ...followed(NASA, ['science']) });

        const result = renderFollows();

        expect(result.current.nasa).toMatchObject({ state: 'none', categoryName: null });

        await press(result, 'nasa');
        expect(result.current.nasa).toMatchObject({ state: 'followed-now', categoryName: null });

        await act(async () => api.release());
        await waitFor(() => expect(result.current.nasa).toMatchObject({ state: 'followed-now', categoryName: 'Science' }));
        expect(writes()).toEqual([{ path: FOLLOW, body: { feedIds: ['f-nasa'] } }]);
        expect(shownToast()).toBeNull();
        await waitFor(() => expect(announced()).toBe('Following NASA, in Science.'));
    });

    // The wish ends and the list changes in the same turn: neither may show without the other.
    test('never turns back in between, neither for a follow nor for an undo', async () => {
        api.answer('POST', FOLLOW, followed(NASA, ['science']));
        api.answer('POST', UNDO, { body: { undo: null } });

        const seen: string[] = [];
        const { result } = renderHook(() => {
            const nasa = useFollow(NASA_FEED);

            if (seen.at(-1) !== nasa.state)
                seen.push(nasa.state);

            return nasa;
        }, { wrapper: ReaderScreen });

        await act(async () => result.current.press());
        await waitFor(() => expect(result.current.categoryName).toBe('Science'));
        await act(async () => result.current.press());
        await waitFor(() => expect(announced()).toBe('Unfollowed NASA.'));

        expect(seen).toEqual(['none', 'followed-now', 'none']);
    });

    test('a feed in the list from before is followed before, in its category or in none', () => {
        const lists = { categories: WITH_SCIENCE, subscriptions: { subscriptions: [NASA, { ...QUANTA, categoryId: null }] }, preferences: PREFERENCES };
        const result = renderFollows(({ children }) => <ReaderScreen lists={lists}>{children}</ReaderScreen>);

        expect(result.current.nasa).toMatchObject({ state: 'followed-before', categoryName: 'Science' });
        expect(result.current.quanta).toMatchObject({ state: 'followed-before', categoryName: 'Uncategorized' });
    });

    test('a feed that went meanwhile is simply not followed', async () => {
        api.answer('POST', FOLLOW, { body: { subscriptions: [], newCategoryIds: [] } });

        const result = renderFollows();

        await press(result, 'nasa');

        await waitFor(() => expect(result.current.nasa.state).toBe('none'));
        expect(writes()).toHaveLength(1);
        expect(shownToast()).toBeNull();
        expect(announced()).toBe('');
    });

    test('works from a page with a cache of its own, as an unfollowed article has', async () => {
        api.answer('POST', FOLLOW, followed(NASA, ['science']));

        const ownCache = createQueryClient();
        const result = renderFollows(({ children }) => (
            <ReaderScreen>
                <QueryClientProvider client={ownCache}>{children}</QueryClientProvider>
            </ReaderScreen>
        ));

        await press(result, 'nasa');

        await waitFor(() => expect(result.current.nasa).toMatchObject({ state: 'followed-now', categoryName: 'Science' }));
        expect(ownCache.getQueryCache().getAll()).toEqual([]);
    });
});

describe('pressing again before the answer', () => {
    test('an undo waits for the follow, then takes it back with its category', async () => {
        api.answer('POST', FOLLOW, { held: true, ...followed(NASA, ['science']) });
        api.answer('POST', UNDO, { held: true, body: { undo: null } });

        const result = renderFollows();

        await press(result, 'nasa');
        await press(result, 'nasa');
        expect(result.current.nasa.state).toBe('none');
        expect(writes()).toHaveLength(1);

        await act(async () => api.release());
        await waitFor(() => expect(writes()).toHaveLength(2));
        expect(result.current.nasa.state).toBe('none');
        // It was followed for a moment, but that is no news to the reader.
        expect(announced()).toBe('');
        expect(writes()[1]).toEqual({ path: UNDO, body: { ids: ['s-nasa'], emptyCategoryIds: ['science'] } });

        await act(async () => api.release());
        await waitFor(() => expect(announced()).toBe('Unfollowed NASA.'));
        expect(result.current.nasa.state).toBe('none');
    });

    test('follow, undo, follow ends followed, with one request', async () => {
        api.answer('POST', FOLLOW, { held: true, ...followed(NASA, ['science']) });

        const result = renderFollows();

        await press(result, 'nasa');
        await press(result, 'nasa');
        await press(result, 'nasa');
        await act(async () => api.release());

        await waitFor(() => expect(announced()).toBe('Following NASA, in Science.'));
        expect(result.current.nasa.state).toBe('followed-now');
        expect(writes()).toHaveLength(1);
    });

    test('a follow pressed during an undo waits for it, and the undo is no news', async () => {
        api.answer('POST', FOLLOW, followed(NASA, ['science']), { held: true, ...followed({ ...NASA, id: 's-nasa-again' }) });
        api.answer('POST', UNDO, { held: true, body: { undo: null } });

        const result = renderFollows();

        await press(result, 'nasa');
        await waitFor(() => expect(announced()).toBe('Following NASA, in Science.'));
        await press(result, 'nasa');
        await press(result, 'nasa');
        expect(result.current.nasa.state).toBe('followed-now');
        expect(writes()).toHaveLength(2);

        await act(async () => api.release());
        await waitFor(() => expect(writes()).toHaveLength(3));
        expect(announced()).toBe('Following NASA, in Science.');

        await act(async () => api.release());
        await waitFor(() => expect(result.current.nasa).toMatchObject({ state: 'followed-now', categoryName: 'Science' }));
    });

    test('a follow that fails after it was undone has nothing to say', async () => {
        api.answer('POST', FOLLOW, { held: true, ...SERVER_ERROR });

        const result = renderFollows();

        await press(result, 'nasa');
        await press(result, 'nasa');
        await act(async () => api.release());

        expect(result.current.nasa.state).toBe('none');
        expect(writes()).toHaveLength(1);
        expect(shownToast()).toBeNull();
    });

    test('another feed does not wait', async () => {
        api.answer('POST', FOLLOW, { held: true, ...followed(NASA, ['science']) }, { held: true, ...followed(QUANTA) });

        const result = renderFollows();

        await press(result, 'nasa');
        await press(result, 'quanta');

        expect(writes().map((write) => write.body)).toEqual([{ feedIds: ['f-nasa'] }, { feedIds: ['f-quanta'] }]);
        await act(async () => api.release());
        await waitFor(() => expect(result.current.quanta).toMatchObject({ state: 'followed-now', categoryName: 'Science' }));
    });
});

describe('undoing', () => {
    test('asks nothing, and the last feed in a category this visit made takes it along', async () => {
        api.answer('POST', FOLLOW, followed(NASA, ['science']), followed(QUANTA));
        api.answer('POST', UNDO, { body: { undo: null } }, { body: { undo: null } });

        const result = renderFollows();

        await press(result, 'nasa');
        await press(result, 'quanta');
        await waitFor(() => expect(result.current.quanta.categoryName).toBe('Science'));
        await press(result, 'nasa');
        await press(result, 'quanta');

        await waitFor(() => expect(writes()).toHaveLength(4));
        expect(writes().slice(2).map((write) => write.body)).toEqual([
            { ids: ['s-nasa'], emptyCategoryIds: ['science'] },
            { ids: ['s-quanta'], emptyCategoryIds: ['science'] },
        ]);
        expect([result.current.nasa.state, result.current.quanta.state]).toEqual(['none', 'none']);
        expect(shownToast()).toBeNull();
    });

    test('that fails turns the button back, and Try Again undoes it after all', async () => {
        api.answer('POST', FOLLOW, followed(NASA, ['science']));
        api.answer('POST', UNDO, SERVER_ERROR, { body: { undo: null } });

        const result = renderFollows();

        await press(result, 'nasa');
        await waitFor(() => expect(result.current.nasa.categoryName).toBe('Science'));
        await press(result, 'nasa');

        await waitFor(() => expect(shownToast()).toMatchObject({ tone: 'error', lead: 'Couldn’t Undo', name: 'NASA' }));
        expect(result.current.nasa).toMatchObject({ state: 'followed-now', categoryName: 'Science' });

        await act(async () => shownToast()?.onRetry?.());
        await waitFor(() => expect(result.current.nasa.state).toBe('none'));
        expect(shownToast()).toBeNull();
    });
});

describe('a follow that fails', () => {
    test('turns the button back, says why, and Try Again presses it again', async () => {
        api.answer('POST', FOLLOW, { networkError: true }, followed(NASA, ['science']));

        const result = renderFollows();

        await press(result, 'nasa');

        await waitFor(() => expect(shownToast()).toMatchObject({ tone: 'error', lead: 'Couldn’t Follow', name: 'NASA' }));
        expect(shownToast()?.message).toContain('isn’t answering');
        expect(result.current.nasa.state).toBe('none');

        await act(async () => shownToast()?.onRetry?.());
        await waitFor(() => expect(result.current.nasa.state).toBe('followed-now'));
        expect(shownToast()).toBeNull();
    });

    test('a press on the button itself takes its own error away, and no other feed’s', async () => {
        api.answer('POST', FOLLOW, SERVER_ERROR, followed(QUANTA), followed(NASA, ['science']));

        const result = renderFollows();

        await press(result, 'nasa');
        await waitFor(() => expect(shownToast()?.name).toBe('NASA'));
        await press(result, 'quanta');
        await waitFor(() => expect(result.current.quanta.categoryName).toBe('Science'));
        expect(shownToast()?.name).toBe('NASA');

        await press(result, 'nasa');
        await waitFor(() => expect(result.current.nasa.categoryName).toBe('Science'));
        expect(shownToast()).toBeNull();
    });

    test('a limit is named, with nothing to try again', async () => {
        api.answer('POST', FOLLOW, { status: 409, body: { error: { code: 'category_limit_reached', message: '', retryable: false } } });

        const result = renderFollows();

        await press(result, 'nasa');

        await waitFor(() => expect(shownToast()?.message).toBe('100 categories is the limit. Delete one to make room.'));
        expect(shownToast()?.onRetry).toBeUndefined();
    });

    test('an ended session goes to sign in, without a toast', async () => {
        api.answer('POST', FOLLOW, { status: 401, body: { error: { code: 'unauthorized', message: '', retryable: false } } });

        const result = renderFollows();

        await press(result, 'nasa');

        await waitFor(() => expect(navigations).toHaveLength(1));
        expect(shownToast()).toBeNull();
    });
});
