// replaceFeed, once the add-feed dialog has closed: one unsubscribe of the broken feed with the usual toast (an honest
// one when Undo can't bring it back), then the new feed's page and heading, only from the old page and only if it worked.

import { withDom } from '../../../helpers/dom';
import type { SubscriptionUndo } from '@frontpage/shared';
import { act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { replaceFeed, type FeedReplace } from '../../../../src/app/user/_lib/replace-feed';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { CATEGORY_LIST, found, PREFERENCES, renderReaderLibrary, shownToast, subscription, SUBSCRIPTION_LIST } from '../../../helpers/reader';

withDom();

const UNDO = { subscriptions: [], marks: [] } as unknown as SubscriptionUndo;

const REPLACE: FeedReplace = { oldSubscriptionId: 's-css', newFeedId: 'f-new', isReading: false };

let api: ApiStub;
let replaced: string[];
let heading: HTMLElement;

beforeEach(() => {
    api = stubApi();
    api.answer('GET', '/api/categories', ...Array.from({ length: 3 }, () => ({ body: CATEGORY_LIST })));
    replaced = [];

    // The new feed's page, already there, so its heading takes focus at once.
    const page = document.createElement('main');

    page.innerHTML = '<h1 tabindex="-1">CSS-Tricks (new)</h1>';
    document.body.append(page);
    heading = found(page.querySelector('h1') ?? undefined);
});

afterEach(() => {
    api.restore();
    heading.closest('main')?.remove();
    // Back to the page the test DOM opens on (register-dom), which other files' tests expect.
    history.replaceState(null, '', '/user');
});

async function replace(change: Partial<FeedReplace> = {}, from = '/user/f/f-css', hasNew = true) {
    history.replaceState(null, '', from);

    const lists = { categories: CATEGORY_LIST, subscriptions: { subscriptions: hasNew ? [...SUBSCRIPTION_LIST.subscriptions, subscription('s-new', 'f-new', 'CSS-Tricks (new)', 'design')] : SUBSCRIPTION_LIST.subscriptions }, preferences: PREFERENCES };
    const { result } = renderReaderLibrary(lists);

    // As the router would, the URL becomes the new page's.
    await act(() =>
        replaceFeed({ ...REPLACE, ...change }, result.current.subscriptions, (href) => {
            replaced.push(href);
            history.replaceState(null, '', href);
        }));

    return result;
}

const deletes = () => api.requests.filter((request) => request.path === '/api/subscriptions/delete');

describe('replaceFeed', () => {
    test('unsubscribes the old feed once, with Undo, then opens the new feed and focuses its heading', async () => {
        api.answer('POST', '/api/subscriptions/delete', { body: { undo: UNDO } });

        await replace();

        expect(deletes().map((request) => request.body)).toEqual([{ ids: ['s-css'] }]);
        expect(shownToast()?.message).toBe('from CSS-Tricks.');
        expect(shownToast()?.onUndo).toBeDefined();
        expect(replaced).toEqual(['/user/f/f-new']);
        expect(document.activeElement).toBe(heading);
    });

    test("Undo can't bring it back (too many read marks): the toast says so and offers none", async () => {
        api.answer('POST', '/api/subscriptions/delete', { body: { undo: null } });

        await replace();

        expect(shownToast()?.message).toBe("from CSS-Tricks. Undo can't bring back CSS-Tricks.");
        expect(shownToast()?.onUndo).toBeUndefined();
    });

    test('a failed unsubscribe stays on the page', async () => {
        api.answer('POST', '/api/subscriptions/delete', { status: 500, body: { error: { code: 'internal_error', message: '', retryable: true } } });

        await replace();

        expect(shownToast()?.tone).toBe('error');
        expect(replaced).toEqual([]);
        expect(document.activeElement).not.toBe(heading);
    });

    test('a replacement taken back (its Undo ran) leaves the old feed alone', async () => {
        await replace({}, '/user/f/f-css', false);

        expect(deletes()).toHaveLength(0);
        expect(replaced).toEqual([]);
    });

    test.each([
        ['on another page', {}, '/user'],
        ['after Start reading', { isReading: true }, '/user/f/f-css'],
    ])('%s, the old feed goes but the page stays the reader’s', async (_, change, from) => {
        api.answer('POST', '/api/subscriptions/delete', { body: { undo: UNDO } });

        await replace(change, from);

        expect(deletes()).toHaveLength(1);
        expect(replaced).toEqual([]);
    });
});
