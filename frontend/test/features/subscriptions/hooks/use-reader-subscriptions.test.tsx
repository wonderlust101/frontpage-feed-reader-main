// The reader's subscriptions as the shell and Settings use them: adding, moves, unsubscribes and titles, with what a
// failure takes back and what goes to the server.

import { withDom } from '../../../helpers/dom';
import type { SubscriptionListResponse, SubscriptionUndo } from '@frontpage/shared';
import { act, waitFor } from '@testing-library/react';
import { focusManager } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, setSystemTime, test } from 'bun:test';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { feedTurn } from '../../../../src/features/subscriptions/reader-subscriptions';
import { inTurn } from '../../../../src/lib/in-turn';
import { SUBSCRIPTIONS_KEY } from '../../../../src/lib/query/keys';
import { UNDO_WINDOW_MS } from '../../../../src/components/feedback/toast-queue';
import { announced, CATEGORY_LIST, found, renderReaderLibrary, shownToast, subscription, SUBSCRIPTION_LIST, type ReaderLibrary } from '../../../helpers/reader';

const SERVER_ERROR = { status: 500, body: { error: { code: 'internal_error', message: '', retryable: true } } };

const UNDO = { subscriptions: [], marks: [] } as unknown as SubscriptionUndo;

withDom();

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
    // Counts change after every saved move or unsubscribe, so the categories are read again each time.
    api.answer('GET', '/api/categories', ...Array.from({ length: 10 }, () => ({ body: CATEGORY_LIST })));
});

afterEach(() => {
    api.restore();
    setSystemTime();
});

function feed(library: ReaderLibrary, id: string) {
    return found(library.subscriptions.state.subscriptions.find((subscription) => subscription.id === id));
}

describe('move', () => {
    test('a failed move undoes only the feeds still where it put them', async () => {
        api.answer('PUT', '/api/subscriptions/category', { held: true, ...SERVER_ERROR }, { status: 204 });

        const { result } = renderReaderLibrary();

        act(() => void result.current.subscriptions.move([feed(result.current, 's-css'), feed(result.current, 's-ux')], 'film'));
        await act(async () => result.current.subscriptions.move([feed(result.current, 's-ux')], null));
        await act(async () => api.release());

        await waitFor(() => expect(shownToast()?.tone).toBe('error'));
        expect(feed(result.current, 's-css').categoryId).toBe('design');
        expect(feed(result.current, 's-ux').categoryId).toBeNull();
    });

    test('moved twice and refused both times, a feed is back where the server has it', async () => {
        api.answer('PUT', '/api/subscriptions/category', { held: true, ...SERVER_ERROR }, { held: true, ...SERVER_ERROR });

        const { result, client } = renderReaderLibrary();

        await act(async () => void result.current.subscriptions.move([feed(result.current, 's-css')], 'film'));
        await waitFor(() => expect(feed(result.current, 's-css').categoryId).toBe('film'));
        await act(async () => void result.current.subscriptions.move([feed(result.current, 's-css')], null));
        await waitFor(() => expect(client.isMutating()).toBe(2));
        await act(async () => api.releaseNext());
        await waitFor(() => expect(client.isMutating()).toBe(1));
        await act(async () => api.releaseNext());

        await waitFor(() => expect(client.isMutating()).toBe(0));
        await waitFor(() => expect(feed(result.current, 's-css').categoryId).toBe('design'));
    });

    test('into a category deleted elsewhere: that list is read again too, so the category goes', async () => {
        api.restore();
        api = stubApi();
        api.answer('PUT', '/api/subscriptions/category', { status: 404, body: { error: { code: 'category_not_found', message: '', retryable: false } } });
        api.answer('GET', '/api/subscriptions', { body: SUBSCRIPTION_LIST });
        api.answer('GET', '/api/categories', { body: { ...CATEGORY_LIST, categories: CATEGORY_LIST.categories.filter((category) => category.id !== 'film') } });

        const { result } = renderReaderLibrary();

        await act(async () => void (await result.current.subscriptions.move([feed(result.current, 's-css')], 'film')));

        await waitFor(() => expect(result.current.categories.state.categories.map((category) => category.id)).toEqual(['design']));
        expect(shownToast()?.message).toBe('Looks like that category was deleted in another tab.');
    });

    test("the move toast's Undo sends each feed back to its own category", async () => {
        api.answer('PUT', '/api/subscriptions/category', { status: 204 }, { status: 204 }, { status: 204 });

        const { result } = renderReaderLibrary();

        await act(async () => result.current.subscriptions.move([feed(result.current, 's-css'), feed(result.current, 's-misc')], 'film'));
        await act(async () => shownToast()?.onUndo?.());

        await waitFor(() => expect(api.requests.filter((request) => request.method === 'PUT')).toHaveLength(3));

        const backs = api.requests.filter((request) => request.method === 'PUT').slice(1).map((request) => request.body);

        expect(backs).toContainEqual({ ids: ['s-css'], categoryId: 'design' });
        expect(backs).toContainEqual({ ids: ['s-misc'], categoryId: null });
    });
});

describe('unsubscribe', () => {
    test('two unsubscribes join one toast', async () => {
        api.answer('POST', '/api/subscriptions/delete', { body: { undo: UNDO } }, { body: { undo: UNDO } });

        const { result } = renderReaderLibrary();

        await act(async () => void (await result.current.subscriptions.unsubscribe([feed(result.current, 's-css')])));
        await act(async () => void (await result.current.subscriptions.unsubscribe([feed(result.current, 's-misc')])));

        expect(shownToast()).toMatchObject({ name: 'CSS-Tricks and Misc', windowMs: UNDO_WINDOW_MS });
    });

    // Settings leaves many at once, and Follow may be pressed on any of them meanwhile (useFollow).
    test('holds the turn of every feed in it, until a refusal has put them back', async () => {
        api.answer('POST', '/api/subscriptions/delete', { held: true, ...SERVER_ERROR });

        const { result, client } = renderReaderLibrary();
        let listed: number | undefined;

        await act(async () => void result.current.subscriptions.unsubscribe([feed(result.current, 's-css'), feed(result.current, 's-ux')]));

        const next = inTurn(feedTurn('f-ux'), async () => {
            listed = client.getQueryData<SubscriptionListResponse>(SUBSCRIPTIONS_KEY)?.subscriptions.length;
        });

        await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
        expect(listed).toBeUndefined();

        await act(async () => {
            api.release();
            await next;
        });
        expect(listed).toBe(3);
    });

    test('takes the rows out again when its turn comes, though a read of the list brought them back', async () => {
        api.answer('POST', '/api/subscriptions/delete', { held: true, body: { undo: UNDO } });

        const { result, client } = renderReaderLibrary();
        let free = () => {};

        void inTurn(feedTurn('f-css'), () => new Promise<void>((resolve) => free = resolve));
        await act(async () => void result.current.subscriptions.unsubscribe([feed(result.current, 's-css')]));
        act(() => void client.setQueryData(SUBSCRIPTIONS_KEY, SUBSCRIPTION_LIST));
        await act(async () => free());
        await waitFor(() => expect(api.requests.some((request) => request.method === 'POST')).toBeTrue());

        expect(client.getQueryData<SubscriptionListResponse>(SUBSCRIPTIONS_KEY)?.subscriptions.map((entry) => entry.id)).toEqual(['s-ux', 's-misc']);
        await act(async () => api.release());
    });

    test('Try Again takes its turn as well', async () => {
        api.answer('POST', '/api/subscriptions/delete', SERVER_ERROR, { held: true, body: { undo: UNDO } });

        const { result } = renderReaderLibrary();
        let hasRun = false;

        await act(async () => void (await result.current.subscriptions.unsubscribe([feed(result.current, 's-css')])));
        await act(async () => shownToast()?.onRetry?.());

        const next = inTurn(feedTurn('f-css'), async () => {
            hasRun = true;
        });

        await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
        expect(hasRun).toBeFalse();

        await act(async () => {
            api.release();
            await next;
        });
        expect(hasRun).toBeTrue();
    });

    test('a restore that fails names the feeds', async () => {
        api.answer('POST', '/api/subscriptions/delete', { body: { undo: UNDO } });
        api.answer('POST', '/api/subscriptions/restore', SERVER_ERROR);

        const { result } = renderReaderLibrary();

        await act(async () => void (await result.current.subscriptions.unsubscribe([feed(result.current, 's-css')])));
        await act(async () => shownToast()?.onUndo?.());

        await waitFor(() => expect(shownToast()).toMatchObject({ tone: 'error', lead: 'Couldn’t restore', name: 'CSS-Tricks' }));
    });
});

// Undo on Add Feed's card, while Follow may be pressed on the same feed in its topics (useFollow).
describe('takeBack', () => {
    test('waits for the feed’s turn, and takes the row out again if a read of the list brought it back', async () => {
        api.answer('POST', '/api/subscriptions/delete', { body: { undo: null } });

        const { result, client } = renderReaderLibrary();
        let free = () => {};
        let failure: unknown = 'none yet';
        const listed = () => client.getQueryData<SubscriptionListResponse>(SUBSCRIPTIONS_KEY)?.subscriptions.map((entry) => entry.id);

        void inTurn(feedTurn('f-css'), () => new Promise<void>((resolve) => free = resolve));
        await act(async () => void result.current.subscriptions.takeBack(feed(result.current, 's-css')).then((answer) => failure = answer));
        // Out of the list at once all the same.
        expect(listed()).toEqual(['s-ux', 's-misc']);
        expect(api.requests.filter((request) => request.method === 'POST')).toHaveLength(0);

        act(() => void client.setQueryData(SUBSCRIPTIONS_KEY, SUBSCRIPTION_LIST));
        await act(async () => free());
        await waitFor(() => expect(failure).toBeNull());

        expect(api.requests.find((request) => request.method === 'POST')?.body).toEqual({ ids: ['s-css'] });
        expect(listed()).toEqual(['s-ux', 's-misc']);
    });

    test('holds the turn until a refusal has put the feed back', async () => {
        api.answer('POST', '/api/subscriptions/delete', { held: true, ...SERVER_ERROR });

        const { result, client } = renderReaderLibrary();
        let listed: number | undefined;

        await act(async () => void result.current.subscriptions.takeBack(feed(result.current, 's-css')));

        const next = inTurn(feedTurn('f-css'), async () => {
            listed = client.getQueryData<SubscriptionListResponse>(SUBSCRIPTIONS_KEY)?.subscriptions.length;
        });

        await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
        expect(listed).toBeUndefined();

        await act(async () => {
            api.release();
            await next;
        });
        expect(listed).toBe(3);
    });
});

describe('focus', () => {
    test('Undo after an unsubscribe sends focus to the feeds that came back', async () => {
        api.answer('POST', '/api/subscriptions/delete', { body: { undo: UNDO } });
        api.answer('POST', '/api/subscriptions/restore', { body: { subscriptions: [found(SUBSCRIPTION_LIST.subscriptions[0])], failed: [] } });

        const { result, focusCalls } = renderReaderLibrary();

        await act(async () => void (await result.current.subscriptions.unsubscribe([feed(result.current, 's-css')])));
        await act(async () => shownToast()?.onUndo?.());

        await waitFor(() => expect(focusCalls).toEqual(['feeds:s-css']));
    });

    test('Undo after a move sends focus to the feeds where they went back to', async () => {
        api.answer('PUT', '/api/subscriptions/category', { status: 204 }, { status: 204 });

        const { result, focusCalls } = renderReaderLibrary();

        await act(async () => result.current.subscriptions.move([feed(result.current, 's-css')], 'film'));
        await act(async () => shownToast()?.onUndo?.());

        await waitFor(() => expect(focusCalls).toEqual(['feeds:s-css']));
    });

    test('an Undo of a move that is refused says nothing is back, and sends focus to the feeds where they still are', async () => {
        api.answer('PUT', '/api/subscriptions/category', { status: 204 }, SERVER_ERROR);

        const { result, focusCalls } = renderReaderLibrary();

        await act(async () => result.current.subscriptions.move([feed(result.current, 's-css')], 'film'));
        await act(async () => shownToast()?.onUndo?.());

        await waitFor(() => expect(shownToast()?.lead).toBe('Couldn’t move'));
        expect(feed(result.current, 's-css').categoryId).toBe('film');
        expect([announced(), focusCalls]).toEqual(['', ['feeds:s-css']]);
    });

    test('an Undo of a move that is refused for some names the ones that are back', async () => {
        api.answer('PUT', '/api/subscriptions/category', { status: 204 }, SERVER_ERROR, { status: 204 });

        const { result, focusCalls } = renderReaderLibrary();

        await act(async () => result.current.subscriptions.move([feed(result.current, 's-css'), feed(result.current, 's-misc')], 'film'));
        await act(async () => shownToast()?.onUndo?.());

        await waitFor(() => expect(announced()).toBe('Moved back: Misc.'));
        expect(focusCalls).toEqual(['feeds:s-misc']);
    });

    // Closed from inside: Dismiss, or Escape with focus in the toast.
    test("the unsubscribe toast, closed from inside, sends focus to the screen's home", async () => {
        api.answer('POST', '/api/subscriptions/delete', { body: { undo: UNDO } });

        const { result, focusCalls } = renderReaderLibrary();

        await act(async () => void (await result.current.subscriptions.unsubscribe([feed(result.current, 's-css')])));
        act(() => shownToast()?.refocus?.());

        expect(focusCalls).toEqual(['home']);
    });

    test("a failed unsubscribe's toast sends focus back to the feeds, which stay", async () => {
        api.answer('POST', '/api/subscriptions/delete', SERVER_ERROR);

        const { result, focusCalls } = renderReaderLibrary();

        await act(async () => void (await result.current.subscriptions.unsubscribe([feed(result.current, 's-css')])));
        act(() => shownToast()?.refocus?.());

        expect(focusCalls).toEqual(['feeds:s-css']);
    });

    test("a failed unsubscribe of a feed already gone elsewhere sends focus to the screen's home", async () => {
        api.answer('POST', '/api/subscriptions/delete', { status: 404, body: { error: { code: 'not_found', message: '', retryable: false } } });
        api.answer('GET', '/api/subscriptions', { body: SUBSCRIPTION_LIST });

        const { result, focusCalls } = renderReaderLibrary();

        await act(async () => void (await result.current.subscriptions.unsubscribe([feed(result.current, 's-css')])));
        act(() => shownToast()?.refocus?.());

        expect(focusCalls).toEqual(['home']);
    });

    test("a failed move's toast sends focus to the feeds where they stayed", async () => {
        api.answer('PUT', '/api/subscriptions/category', SERVER_ERROR);

        const { result, focusCalls } = renderReaderLibrary();

        await act(async () => void (await result.current.subscriptions.move([feed(result.current, 's-css')], 'film')));
        act(() => shownToast()?.refocus?.());

        expect(focusCalls).toEqual(['feeds:s-css']);
    });
});

describe('unsubscribe', () => {
    test.each([
        ['everything can come back', { undo: UNDO, areMarksLost: false }, undefined, true],
        ['too many articles were read one by one', { undo: UNDO, areMarksLost: true }, 'Undo can’t bring back what you’ve read.', true],
        ['too many feeds went', { undo: null, areMarksLost: true }, 'Undo can’t bring back CSS-Tricks.', false],
    ])('the toast, when %s', async (_, body, message, offersUndo) => {
        api.answer('POST', '/api/subscriptions/delete', { body });

        const { result } = renderReaderLibrary();

        await act(async () => void (await result.current.subscriptions.unsubscribe([feed(result.current, 's-css')])));

        expect([shownToast()?.message, shownToast()?.onUndo !== undefined]).toEqual([message, offersUndo]);
    });
});

describe('rename', () => {
    test('a refused title returns why and leaves the title alone', async () => {
        api.answer('PATCH', '/api/subscriptions/s-css', { status: 400, body: { error: { code: 'bad_request', message: '', retryable: false } } });

        const { result } = renderReaderLibrary();
        let problem: string | undefined;

        await act(async () => {
            problem = await result.current.subscriptions.rename(feed(result.current, 's-css'), 'Tricks');
        });

        expect(problem).toBeString();
        expect(feed(result.current, 's-css').title).toBe('CSS-Tricks');
    });
});

describe('rename, twice in a row', () => {
    test('both titles refused: the saved one is back, and the second is told why', async () => {
        api.answer('PATCH', '/api/subscriptions/s-css', { held: true, ...SERVER_ERROR }, SERVER_ERROR);

        const { result } = renderReaderLibrary();
        let second: Promise<unknown> | undefined;

        await act(async () => void result.current.subscriptions.rename(feed(result.current, 's-css'), 'Tricks'));
        await waitFor(() => expect(feed(result.current, 's-css').title).toBe('Tricks'));
        await act(async () => {
            second = result.current.subscriptions.rename(feed(result.current, 's-css'), 'CSS');
        });
        await act(async () => api.release());

        expect(await second).toBeString();
        await waitFor(() => expect(feed(result.current, 's-css')).toMatchObject({ title: 'CSS-Tricks', customTitle: null }));
    });

    test("the second retitle of a feed waits for the first one's answer, so the newest slug is the one kept", async () => {
        const css = found(SUBSCRIPTION_LIST.subscriptions[0]);
        const saved = (title: string, slug: string) => ({ held: true, body: { subscription: { ...css, customTitle: title, title, slug } } });

        api.answer('PATCH', '/api/subscriptions/s-css', saved('B', 'b'), saved('C', 'c'));

        const { result } = renderReaderLibrary();
        const renames = () => api.requests.filter((sent) => sent.method === 'PATCH');

        act(() => void result.current.subscriptions.rename(feed(result.current, 's-css'), 'B'));
        act(() => void result.current.subscriptions.rename(feed(result.current, 's-css'), 'C'));
        await waitFor(() => expect(feed(result.current, 's-css').title).toBe('C'));
        await act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
        expect(renames()).toHaveLength(1);

        await act(async () => api.release());
        await waitFor(() => expect(renames()).toHaveLength(2));
        await act(async () => api.release());

        await waitFor(() => expect(feed(result.current, 's-css').slug).toBe('c'));
        expect(feed(result.current, 's-css').title).toBe('C');
    });
});

describe('reading the list', () => {
    test('a return to the tab after 30 seconds reads the subscriptions again too', async () => {
        const retitled = { subscriptions: SUBSCRIPTION_LIST.subscriptions.map((entry) => ({ ...entry, title: `${entry.title} (new)` })) };

        api.answer('GET', '/api/subscriptions', { body: retitled });

        const { result } = renderReaderLibrary();

        setSystemTime(new Date(Date.now() + 31_000));
        act(() => {
            focusManager.setFocused(false);
            focusManager.setFocused(true);
        });

        await waitFor(() => expect(feed(result.current, 's-css').title).toBe('CSS-Tricks (new)'));
    });
});

describe('subscribe', () => {
    const NNG = { ...subscription('s-nng', 'f-nng', 'NN/g', 'design'), description: 'UX research' };

    test('a new feed joins the list, with the page it was found on', async () => {
        api.answer('POST', '/api/subscriptions', { status: 201, body: { subscription: NNG, foundOn: 'https://www.nngroup.com/' } });

        const { result } = renderReaderLibrary();
        const outcome = await act(() => result.current.subscriptions.subscribe('nngroup.com', 'design', new AbortController().signal));

        expect(outcome).toEqual({ kind: 'added', subscription: NNG, foundOn: 'https://www.nngroup.com/' });
        expect(api.requests.find((request) => request.method === 'POST')?.body).toEqual({ url: 'nngroup.com', categoryId: 'design' });
        await waitFor(() => expect(feed(result.current, 's-nng').title).toBe('NN/g'));
    });

    test('a feed already followed points at its subscription, and the list stays as it is', async () => {
        api.answer('POST', '/api/subscriptions', {
            status: 409,
            body: { error: { code: 'already_subscribed', message: '', retryable: false, subscriptionId: 's-css' } },
        });

        const { result } = renderReaderLibrary();
        const outcome = await act(() => result.current.subscriptions.subscribe('css-tricks.com', null, new AbortController().signal));

        expect(outcome).toEqual({ kind: 'already', subscriptionId: 's-css' });
        expect(result.current.subscriptions.state.subscriptions).toHaveLength(3);
    });

    test('a refusal comes back as the failure, with no toast (the dialog shows it)', async () => {
        api.answer('POST', '/api/subscriptions', { status: 422, body: { error: { code: 'not_a_feed', message: '', retryable: false } } });

        const { result } = renderReaderLibrary();
        const outcome = await act(() => result.current.subscriptions.subscribe('example.com', null, new AbortController().signal));

        expect(outcome).toMatchObject({ kind: 'failed', failure: { status: 422, code: 'not_a_feed' } });
        expect(shownToast()).toBeNull();
    });

    test('a cancelled add ends as cancelled, and nothing joins the list', async () => {
        api.answer('POST', '/api/subscriptions', { held: true, status: 201, body: { subscription: NNG, foundOn: null } });

        const { result } = renderReaderLibrary();
        const cancel = new AbortController();
        let adding: Promise<unknown> = Promise.resolve();

        act(() => void (adding = result.current.subscriptions.subscribe('nngroup.com', null, cancel.signal)));
        await waitFor(() => expect(api.requests.some((request) => request.method === 'POST')).toBe(true));
        cancel.abort();
        await act(async () => api.release());

        expect(await adding).toEqual({ kind: 'cancelled' });
        expect(result.current.subscriptions.state.subscriptions).toHaveLength(3);
    });
});
