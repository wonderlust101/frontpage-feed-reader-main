// useRetryFeed with the feed's problem box, as a feed page shows them: what each answer to Retry does to the cache, the
// box and what a screen reader hears.

import { withDom } from '../../../helpers/dom';
import type { Subscription, SubscriptionListResponse } from '@frontpage/shared';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, jest, spyOn, test } from 'bun:test';
import { useEffect } from 'react';
import { FeedProblemBox } from '../../../../src/app/(app)/_components/feed-problem-box';
import { ReaderSession } from '../../../../src/app/(app)/_components/reader-session';
import { useRetryFeed, type RetryControl } from '../../../../src/app/(app)/_hooks/use-retry-feed';
import { feedStatus } from '../../../../src/app/(app)/_lib/feed-status';
import { FeedbackProvider, useFeedbackStore } from '../../../../src/components/feedback/feedback-store';
import { itemsKey } from '../../../../src/features/items/items-query';
import { subscriptionsQuery } from '../../../../src/features/subscriptions/subscriptions-query';
import { ITEM_COUNTS_KEY } from '../../../../src/lib/query/keys';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { refreshes, trackNavigations } from '../../../helpers/navigation';
import { CATEGORY_LIST, found, subscription, PREFERENCES } from '../../../helpers/reader';

withDom();

const FAILING: Subscription = {
    ...subscription('s1', 'f1', 'The Verge', null),
    health: 'error',
    lastSuccessAt: '2026-12-04T07:40:00.000Z',
    lastFetchedAt: '2026-12-04T09:40:00.000Z',
    lastError: { code: 'timeout', message: 'Timed out', upstreamStatus: null, retryable: true },
};
const OTHER = subscription('s2', 'f2', 'Sidebar', null);
const RETRY_PATH = '/api/subscriptions/s1/retry';
const TRIED_AT = '2026-12-04T09:52:00.000Z';

let api: ApiStub;
let client: QueryClient | undefined;
let feedback: ReturnType<typeof useFeedbackStore> | undefined;
let control: RetryControl | undefined;

beforeEach(() => {
    api = stubApi();
    trackNavigations();
});

afterEach(() => {
    api.restore();
});

// The box for s1 as the feed page draws it, from the cached list; nothing once the feed is gone.
function RetryBox() {
    const queryClient = useQueryClient();
    const store = useFeedbackStore();
    const retry = useRetryFeed('s1');
    const { data } = useQuery(subscriptionsQuery);

    useEffect(() => {
        client = queryClient;
        feedback = store;
        control = retry;
    });

    const entry = data?.subscriptions.find((candidate) => candidate.id === 's1');

    return entry ? <FeedProblemBox subscription={entry} status={feedStatus(entry)} retry={retry} /> : null;
}

function renderBox() {
    render(
        <ReaderSession lists={{ categories: CATEGORY_LIST, subscriptions: { subscriptions: [FAILING, OTHER] }, preferences: PREFERENCES }}>
            <FeedbackProvider>
                <RetryBox />
            </FeedbackProvider>
        </ReaderSession>,
    );
}

async function pressRetry() {
    await act(async () => void (await found(control).retry()));
}

function cached(id: string) {
    return found(client?.getQueryData<SubscriptionListResponse>(subscriptionsQuery.queryKey)?.subscriptions.find((entry) => entry.id === id));
}

function said() {
    return feedback?.getState().said.message;
}

function saidCount() {
    return feedback?.getState().said.count;
}

function retryButton() {
    return screen.getByRole('button', { name: 'Check Again' }) as HTMLButtonElement;
}

// The box's Retry line in the dates' place: a polite live region, so the hook doesn't announce it as well. The hidden
// copy of the longest answer, which only keeps the line's height, is skipped.
function statusLine() {
    const line = within(screen.getByRole('region')).getByText(/We tried again at|Try again in/, { ignore: '[aria-hidden="true"]' });

    expect(line.closest('[aria-live="polite"]')).toBeTruthy();

    return line.textContent;
}

// Presses Retry without waiting for the answer, so a test can look while it is in flight.
function startRetry(): Promise<void> {
    let pressed: Promise<void> = Promise.resolve();

    act(() => {
        pressed = found(control).retry();
    });

    return pressed;
}

describe('useRetryFeed', () => {
    test('retry posts to the subscription id', async () => {
        const timeout = spyOn(AbortSignal, 'timeout');

        api.answer('POST', RETRY_PATH, { body: { subscription: { ...FAILING, lastFetchedAt: TRIED_AT } } });
        renderBox();
        await pressRetry();

        expect(api.requests.map(({ method, path }) => `${method} ${path}`)).toEqual([`POST ${RETRY_PATH}`]);
        expect(timeout).toHaveBeenCalledWith(20_000);
        timeout.mockRestore();
    });

    test('the button presses Retry', async () => {
        api.answer('POST', RETRY_PATH, { body: { subscription: { ...FAILING, lastFetchedAt: TRIED_AT } } });
        renderBox();

        await act(async () => void fireEvent.click(retryButton()));

        await waitFor(() => expect(control?.state.kind).toBe('still-failing'));
    });

    test('a working answer is recovered, reloads that feed\'s list and the counts, and announces', async () => {
        const working = { ...FAILING, health: 'active', lastError: null, lastFetchedAt: TRIED_AT } satisfies Subscription;

        api.answer('POST', RETRY_PATH, { body: { subscription: working } });
        renderBox();
        found(client).setQueryData(itemsKey({ kind: 'feed', id: 'f1' }), { pages: [], pageParams: [] });
        found(client).setQueryData(ITEM_COUNTS_KEY, { total: { items: 0, unread: 0 }, categories: [], feeds: [] });
        await pressRetry();

        expect(control?.state).toEqual({ kind: 'recovered' });
        expect(cached('s1')).toMatchObject({ health: 'active', lastError: null });
        expect(cached('s2')).toEqual(OTHER);
        expect(client?.getQueryState(itemsKey({ kind: 'feed', id: 'f1' }))?.isInvalidated).toBe(true);
        expect(client?.getQueryState(ITEM_COUNTS_KEY)?.isInvalidated).toBe(true);
        expect(said()).toBe('This feed is back.');
        expect(screen.getByRole('region', { name: 'This Feed Is Back' })).toBeTruthy();
    });

    test('an answer that is working but stale is still recovered', async () => {
        api.answer('POST', RETRY_PATH, { body: { subscription: { ...FAILING, health: 'stale', lastError: null } } });
        renderBox();
        await pressRetry();

        expect(control?.state).toEqual({ kind: 'recovered' });
        expect(screen.getByText('Back Working')).toBeTruthy();
    });

    test('a still-failing answer says it is still a no-show in the box\'s Retry line only', async () => {
        api.answer('POST', RETRY_PATH, { body: { subscription: { ...FAILING, lastFetchedAt: TRIED_AT } } });
        renderBox();
        await pressRetry();

        expect(control?.state).toEqual({ kind: 'still-failing', triedAt: TRIED_AT, tries: 1 });
        expect(cached('s1').lastFetchedAt).toBe(TRIED_AT);
        expect(saidCount()).toBe(0);
        expect(statusLine()).toMatch(/^Still a no-show\. We tried again at \S.*\.$/);
        expect(retryButton().disabled).toBe(false);
    });

    test('failed checks in a row are counted, and one that works starts the count over', async () => {
        const failing = { body: { subscription: { ...FAILING, lastFetchedAt: TRIED_AT } } };
        const working = { body: { subscription: { ...FAILING, health: 'active', lastError: null } } };

        api.answer('POST', RETRY_PATH, failing, failing, working, failing);
        renderBox();
        await pressRetry();
        await pressRetry();
        expect(control?.state).toEqual({ kind: 'still-failing', triedAt: TRIED_AT, tries: 2 });

        await pressRetry();
        await pressRetry();
        expect(control?.state).toEqual({ kind: 'still-failing', triedAt: TRIED_AT, tries: 1 });
    });

    test('status 0 online reloads the subscriptions and shows still-failing from them', async () => {
        api.answer('POST', RETRY_PATH, { networkError: true });
        api.answer('GET', '/api/subscriptions', { body: { subscriptions: [{ ...FAILING, lastFetchedAt: TRIED_AT }, OTHER] } });
        renderBox();
        await pressRetry();

        expect(api.requests.map(({ method, path }) => `${method} ${path}`)).toEqual([`POST ${RETRY_PATH}`, 'GET /api/subscriptions']);
        expect(control?.state).toEqual({ kind: 'still-failing', triedAt: TRIED_AT, tries: 1 });
        expect(saidCount()).toBe(0);
    });

    test('status 0 online stays busy until the reloaded list says how the retry went', async () => {
        api.answer('POST', RETRY_PATH, { networkError: true });
        api.answer('GET', '/api/subscriptions', { held: true, body: { subscriptions: [{ ...FAILING, lastFetchedAt: TRIED_AT }, OTHER] } });
        renderBox();

        const pressed = startRetry();

        await waitFor(() => expect(api.requests).toHaveLength(2));
        expect(control?.state).toEqual({ kind: 'retrying' });
        expect(screen.getByRole('button', { name: 'Checking…' }).getAttribute('aria-busy')).toBe('true');

        await act(async () => {
            api.release();
            await pressed;
        });

        expect(control?.state).toEqual({ kind: 'still-failing', triedAt: TRIED_AT, tries: 1 });
    });

    test('a second retry while one is in flight sends nothing', async () => {
        api.answer('POST', RETRY_PATH, { held: true, body: { subscription: { ...FAILING, lastFetchedAt: TRIED_AT } } });
        renderBox();

        const pressed = startRetry();

        await waitFor(() => expect(api.requests).toHaveLength(1));
        await pressRetry();
        expect(api.requests).toHaveLength(1);

        await act(async () => {
            api.release();
            await pressed;
        });

        expect(control?.state).toEqual({ kind: 'still-failing', triedAt: TRIED_AT, tries: 1 });
    });

    test('status 0 online, with the reload failing too, shows the failure toast', async () => {
        api.answer('POST', RETRY_PATH, { networkError: true });
        api.answer('GET', '/api/subscriptions', { status: 404 });
        renderBox();
        await pressRetry();

        expect(control?.state).toEqual({ kind: 'idle' });
        expect(feedback?.getState().queue.shown?.lead).toBe('Couldn’t check the feed');
    });
});

describe('useRetryFeed after a 429', () => {
    // Off but still focusable, so focus stays on it; a press sends nothing.
    function expectWaiting() {
        const button = retryButton();
        const sent = api.requests.length;

        button.focus();
        fireEvent.click(button);

        expect(button.disabled).toBe(false);
        expect(button.getAttribute('aria-disabled')).toBe('true');
        expect(document.activeElement).toBe(button);
        expect(api.requests).toHaveLength(sent);
    }

    beforeEach(() => {
        jest.useFakeTimers();
    });

    afterEach(() => {
        // Bun 1.4: a zero-delay timer left pending under fake timers stalls every real one after them, in later files too.
        act(() => void jest.runOnlyPendingTimers());
        jest.useRealTimers();
    });

    test('429 with Retry-After 5 (a busy site) waits 5 seconds and says "That site is busy"', async () => {
        api.answer('POST', RETRY_PATH, { status: 429, body: { error: { code: 'rate_limited', message: 'Busy', retryable: true } }, headers: { 'Retry-After': '5' } });
        renderBox();
        await pressRetry();

        expect(control?.state).toMatchObject({ kind: 'waiting', reason: 'busy' });
        expect(statusLine()).toBe('That site is busy. Try again in a few seconds.');
        expect(saidCount()).toBe(0);
        expectWaiting();

        act(() => void jest.advanceTimersByTime(4_000));
        expectWaiting();

        act(() => void jest.advanceTimersByTime(1_000));
        expect(retryButton().disabled).toBe(false);
        expect(retryButton().getAttribute('aria-disabled')).toBeNull();
        expect(within(screen.getByRole('region')).queryByText(/Try again in/, { ignore: '[aria-hidden="true"]' })).toBeNull();
    });

    // The reader's own limit asks for 1 to 600 seconds; a busy site always asks for 5.
    test.each(['30', '600'])('429 with Retry-After %s (the reader\'s limit) says "Too many retries at once"', async (seconds) => {
        api.answer('POST', RETRY_PATH, { status: 429, body: { error: { code: 'rate_limited', message: 'Slow down', retryable: true } }, headers: { 'Retry-After': seconds } });
        renderBox();
        await pressRetry();

        expect(control?.state).toMatchObject({ kind: 'waiting', reason: 'limit' });
        expect(statusLine()).toBe('Too many retries at once. Try again in a little while.');
        expect(saidCount()).toBe(0);
        expectWaiting();
    });

    test('429 with no Retry-After waits 60 seconds, as the reader\'s limit', async () => {
        api.answer('POST', RETRY_PATH, { status: 429, body: { error: { code: 'rate_limited', message: 'Slow down', retryable: true } } });
        renderBox();
        await pressRetry();

        expect(control?.state).toMatchObject({ kind: 'waiting', reason: 'limit' });
        expect(statusLine()).toBe('Too many retries at once. Try again in a little while.');
        expect(saidCount()).toBe(0);

        act(() => void jest.advanceTimersByTime(59_000));
        expect(control?.state.kind).toBe('waiting');

        act(() => void jest.advanceTimersByTime(1_000));
        expect(control?.state).toEqual({ kind: 'idle' });
    });

    test("an older wait's timer never ends a newer wait", async () => {
        const answer = (seconds: string) => ({ status: 429, body: { error: { code: 'rate_limited', message: 'Wait', retryable: true } }, headers: { 'Retry-After': seconds } });

        api.answer('POST', RETRY_PATH, answer('5'), answer('600'));
        renderBox();
        await pressRetry();
        act(() => void jest.advanceTimersByTime(2_000));
        // The toast's Try again calls retry() directly, without the box's wait check.
        await pressRetry();

        act(() => void jest.advanceTimersByTime(3_000));

        expect(control?.state).toMatchObject({ kind: 'waiting', reason: 'limit' });
        expectWaiting();
    });
});

describe('useRetryFeed when it fails', () => {
    test('404 refreshes the page', async () => {
        api.answer('POST', RETRY_PATH, { status: 404, body: { error: { code: 'not_found', message: 'Gone', retryable: false } } });
        api.answer('GET', '/api/subscriptions', { body: { subscriptions: [OTHER] } });
        renderBox();
        await pressRetry();

        await waitFor(() => expect(refreshes.count).toBe(1));
        expect(api.requests.map(({ method, path }) => `${method} ${path}`)).toEqual([`POST ${RETRY_PATH}`, 'GET /api/subscriptions']);
        expect(screen.queryByRole('region')).toBeNull();
    });

    test('a feed merged into another one leaves the page: the list is read again, and no card says "back"', async () => {
        api.answer('POST', RETRY_PATH, { body: { subscription: OTHER } });
        api.answer('GET', '/api/subscriptions', { body: { subscriptions: [OTHER] } });
        renderBox();
        await pressRetry();

        await waitFor(() => expect(refreshes.count).toBe(1));
        expect(control?.state).toEqual({ kind: 'idle' });
        expect(client?.getQueryData(subscriptionsQuery.queryKey)?.subscriptions).toEqual([OTHER]);
    });

    test('an answer that is lost, for a feed no longer in the list: the page is drawn again, and nothing says it failed', async () => {
        api.answer('POST', RETRY_PATH, { networkError: true });
        api.answer('GET', '/api/subscriptions', { body: { subscriptions: [OTHER] } });
        renderBox();

        const before = refreshes.count;

        await pressRetry();

        expect(refreshes.count).toBe(before + 1);
        expect(control?.state).toEqual({ kind: 'idle' });
        expect(feedback?.getState().queue.shown).toBeNull();
    });

    test('offline: it says so, without asking for the list', async () => {
        Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
        api.answer('POST', RETRY_PATH, { networkError: true });
        renderBox();
        await pressRetry();
        Reflect.deleteProperty(navigator, 'onLine');

        expect(api.requests.map(({ path }) => path)).toEqual([RETRY_PATH]);
        expect(control?.state).toEqual({ kind: 'idle' });
        expect(feedback?.getState().queue.shown?.message).toContain('offline');
    });

    test('any other failure shows "Couldn\'t retry", whose Try again retries', async () => {
        api.answer('POST', RETRY_PATH, { status: 500, body: { error: { code: 'internal', message: 'Oops', retryable: true } } }, { body: { subscription: { ...FAILING, lastError: null } } });
        renderBox();
        await pressRetry();

        const toast = found(feedback?.getState().queue.shown ?? undefined);

        expect(toast.lead).toBe('Couldn’t check the feed');
        expect(control?.state).toEqual({ kind: 'idle' });

        await act(async () => toast.onRetry?.());
        await waitFor(() => expect(control?.state).toEqual({ kind: 'recovered' }));
    });
});
