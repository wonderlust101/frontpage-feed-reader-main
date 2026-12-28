// useFollow: one feed's presses against the server's answers. Requests for a feed take turns, the last press wins, and an
// undo takes along the category this visit made.

import '../../../helpers/popover';
import { withDom } from '../../../helpers/dom';
import type { CategoryListResponse, Subscription } from '@frontpage/shared';
import { QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';
import { act, render, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { useEffect, type ReactNode } from 'react';
import { useFollow } from '../../../../src/app/(app)/_hooks/use-follow';
import { READER_SOURCE } from '../../../../src/app/(app)/_lib/reader-source';
import { createQueryClient } from '../../../../src/lib/query/client';
import { SUBSCRIPTIONS_KEY } from '../../../../src/lib/query/keys';
import { stubApi, type ApiStub, type StubAnswer } from '../../../helpers/api';
import { navigations, trackNavigations } from '../../../helpers/navigation';
import { announced, CATEGORY_LIST, PREFERENCES, ReaderScreen, shownToast, subscription } from '../../../helpers/reader';

const FOLLOW = '/api/subscriptions/catalogue';
const UNDO = '/api/subscriptions/delete';

const NASA_FEED = { id: 'f-nasa', title: 'NASA' };
const QUANTA_FEED = { id: 'f-quanta', title: 'Quanta' };

const NASA = followedNow('s-nasa', NASA_FEED);
const QUANTA = followedNow('s-quanta', QUANTA_FEED);

const LONG_FOLLOWED = { ...NASA, createdAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString() };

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

// A second list for a follow to read again.
function Totals() {
    useQuery(READER_SOURCE.counts);

    return null;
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

    test('finishes when the reader leaves the page first', async () => {
        api.answer('POST', FOLLOW, { held: true, ...followed(NASA, ['science']) });

        let follow: ReturnType<typeof useFollow> | undefined;

        function Card() {
            const nasa = useFollow(NASA_FEED);

            useEffect(() => {
                follow = nasa;
            });

            return null;
        }

        const { rerender } = render(<Card />, { wrapper: ReaderScreen });

        await act(async () => follow?.press());
        rerender(<p>Another page</p>);
        await act(async () => api.release());
        await waitFor(() => expect(announced()).toBe('Following NASA, in Science.'));

        rerender(<Card />);
        expect(follow).toMatchObject({ state: 'followed-now', categoryName: 'Science' });
    });

    test('is not taken back by a read of the list that began before it', async () => {
        api.answer('GET', '/api/subscriptions', { held: true, body: { subscriptions: [] } });
        api.answer('POST', FOLLOW, followed(NASA, ['science']));

        const { result } = renderHook(() => ({ nasa: useFollow(NASA_FEED), client: useQueryClient() }), { wrapper: ReaderScreen });

        act(() => void result.current.client.refetchQueries({ queryKey: SUBSCRIPTIONS_KEY }));
        await waitFor(() => expect(api.requests).toHaveLength(1));
        await act(async () => result.current.nasa.press());
        await waitFor(() => expect(result.current.nasa.categoryName).toBe('Science'));
        await act(async () => api.release());

        expect(result.current.nasa.state).toBe('followed-now');
    });

    test('is announced as soon as the category is known, not when every list is in', async () => {
        api.answer('POST', FOLLOW, followed(NASA, ['science']));
        api.answer('GET', '/api/items/counts', { body: { total: 1, today: 1 } }, { held: true, body: { total: 2, today: 2 } });

        const result = renderFollows(({ children }) => <ReaderScreen><Totals />{children}</ReaderScreen>);

        await waitFor(() => expect(api.requests).toHaveLength(1));
        await press(result, 'nasa');

        await waitFor(() => expect(announced()).toBe('Following NASA, in Science.'));
        await act(async () => api.release());
    });

    test('is no longer announced once the reader has pressed again', async () => {
        // This time the categories take a while.
        api.restore();
        api = stubApi();
        api.answer('GET', '/api/categories', { held: true, body: WITH_SCIENCE }, { body: WITH_SCIENCE });
        api.answer('POST', FOLLOW, followed(NASA, ['science']));
        api.answer('POST', UNDO, { held: true, body: { undo: null } });

        const result = renderFollows();

        await press(result, 'nasa');
        await waitFor(() => expect(api.requests).toHaveLength(2));
        await press(result, 'nasa');
        await act(async () => api.release('/api/categories'));
        await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
        expect(announced()).toBe('');

        await act(async () => api.release());
        await waitFor(() => expect(announced()).toBe('Unfollowed NASA.'));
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

    // The page's list is old: the feed was followed last week, on another device or before this list could be read.
    test('never takes away a feed that turns out to be followed since last week', async () => {
        api.answer('POST', FOLLOW, { held: true, ...followed(LONG_FOLLOWED) });

        const result = renderFollows();

        await press(result, 'nasa');
        await press(result, 'nasa');
        await act(async () => api.release());

        await waitFor(() => expect(result.current.nasa.state).toBe('followed-before'));
        expect(writes()).toHaveLength(1);
        await waitFor(() => expect(announced()).toBe('Following NASA, in Science.'));
    });

    test('nor when its list could not be read', async () => {
        api.answer('POST', FOLLOW, { held: true, ...followed(LONG_FOLLOWED) });
        api.answer('GET', '/api/subscriptions', { held: true }, { body: { subscriptions: [LONG_FOLLOWED] } });

        const lists = { categories: WITH_SCIENCE, subscriptions: null, preferences: PREFERENCES };
        const result = renderFollows(({ children }) => <ReaderScreen lists={lists}>{children}</ReaderScreen>);

        await press(result, 'nasa');
        await press(result, 'nasa');
        await act(async () => api.release(FOLLOW));

        await waitFor(() => expect(result.current.nasa.state).toBe('followed-before'));
        expect(writes()).toHaveLength(1);
        await act(async () => api.release());
    });

    test('an undo that fails with a follow waiting leaves it followed, with nothing to say about it', async () => {
        api.answer('POST', FOLLOW, followed(NASA, ['science']));
        api.answer('POST', UNDO, { held: true, ...SERVER_ERROR });

        const result = renderFollows();

        await press(result, 'nasa');
        await waitFor(() => expect(result.current.nasa.categoryName).toBe('Science'));
        await press(result, 'nasa');
        await press(result, 'nasa');
        await act(async () => api.release());

        expect(result.current.nasa.state).toBe('followed-now');
        expect(writes()).toHaveLength(2);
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

describe('an answer that gets lost', () => {
    test('is no failure when the server did follow', async () => {
        api.answer('POST', FOLLOW, { networkError: true });
        api.answer('GET', '/api/subscriptions', { body: { subscriptions: [NASA] } });

        const result = renderFollows();

        await press(result, 'nasa');

        await waitFor(() => expect(result.current.nasa).toMatchObject({ state: 'followed-now', categoryName: 'Science' }));
        expect(shownToast()).toBeNull();
    });

    test('still lets the last press win', async () => {
        api.answer('POST', FOLLOW, { held: true, networkError: true });
        api.answer('GET', '/api/subscriptions', { body: { subscriptions: [NASA] } });
        api.answer('POST', UNDO, { body: { undo: null } });

        const result = renderFollows();

        await press(result, 'nasa');
        await press(result, 'nasa');
        await act(async () => api.release());

        await waitFor(() => expect(writes().map((write) => write.path)).toEqual([FOLLOW, UNDO]));
        await waitFor(() => expect(announced()).toBe('Unfollowed NASA.'));
        expect(result.current.nasa.state).toBe('none');
        expect(shownToast()).toBeNull();
    });

    // The app never reads a whole list while a write is on its way, so the lost one has to be asked for on its own.
    test('is asked about while another feed’s request is still on its way', async () => {
        api.answer('POST', FOLLOW, { networkError: true }, { held: true, ...followed(QUANTA) });
        api.answer('GET', '/api/subscriptions', { held: true, body: { subscriptions: [NASA] } });

        const result = renderFollows();

        await press(result, 'nasa');
        await press(result, 'quanta');
        await act(async () => api.release('/api/subscriptions'));

        await waitFor(() => expect(result.current.nasa.state).toBe('followed-now'));
        expect(shownToast()).toBeNull();
        await act(async () => api.release());
        await waitFor(() => expect(result.current.nasa.categoryName).toBe('Science'));
    });
});

describe('a follow that fails', () => {
    test('turns the button back, says why, and Try Again presses it again', async () => {
        api.answer('POST', FOLLOW, { networkError: true }, followed(NASA, ['science']));
        api.answer('GET', '/api/subscriptions', { body: { subscriptions: [] } });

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

    test('while another one made a category still gets that one its name', async () => {
        api.answer('POST', FOLLOW, { held: true, ...followed(NASA, ['science']) }, { ...SERVER_ERROR, held: true });

        const result = renderFollows();

        await press(result, 'nasa');
        await press(result, 'quanta');
        await act(async () => api.releaseNext());
        await waitFor(() => expect(result.current.nasa.state).toBe('followed-now'));
        expect(result.current.nasa.categoryName).toBeNull();

        await act(async () => api.release());
        await waitFor(() => expect(shownToast()?.name).toBe('Quanta'));
        await waitFor(() => expect(result.current.nasa.categoryName).toBe('Science'));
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
