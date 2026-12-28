// "In Science" on a card, once its feed is followed there: at once by the topic's name, then by the reader's own category.

import '../../../../helpers/popover';
import { withDom } from '../../../../helpers/dom';
import type { Subscription } from '@frontpage/shared';
import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { FollowButton } from '../../../../../src/app/(app)/_components/follow-button';
import { FiledIn } from '../../../../../src/app/(app)/discover/_components/filed-in';
import { stubApi, type ApiStub } from '../../../../helpers/api';
import { restoreGlobals, setGlobal } from '../../../../helpers/globals';
import { CATEGORY_LIST, PREFERENCES, ReaderScreen, subscription } from '../../../../helpers/reader';

withDom();

const FEED = { id: 'f-nasa', title: 'NASA' };
const TOPIC = { name: 'Science', color: 'var(--color-field-aqua)' };

let api: ApiStub;
// The text's own width and its place's, which happy-dom doesn't lay out.
let width = { text: 80, place: 100 };

beforeEach(() => {
    api = stubApi();
    width = { text: 80, place: 100 };
    setGlobal('ResizeObserver', class {
        observe() {}
        disconnect() {}
    });
    Object.defineProperties(HTMLSpanElement.prototype, {
        scrollWidth: { configurable: true, get: () => width.text },
        clientWidth: { configurable: true, get: () => width.place },
    });
});

afterEach(() => {
    Reflect.deleteProperty(HTMLSpanElement.prototype, 'scrollWidth');
    Reflect.deleteProperty(HTMLSpanElement.prototype, 'clientWidth');
    restoreGlobals();
    api.restore();
});

function show(followed: Subscription[] = []) {
    render(
        <ReaderScreen lists={{ categories: CATEGORY_LIST, subscriptions: { subscriptions: followed }, preferences: PREFERENCES }}>
            <FiledIn feed={FEED} topic={TOPIC} />
            <FollowButton feed={FEED} />
        </ReaderScreen>,
    );
}

const filed = () => document.querySelector<HTMLElement>('.discover-filed');
const nasa = subscription('s-nasa', 'f-nasa', 'NASA', 'design');

async function follow() {
    api.answer('GET', '/api/categories', { body: CATEGORY_LIST });
    api.answer('POST', '/api/subscriptions/catalogue', { held: true, body: { subscriptions: [nasa], newCategoryIds: [], newSubscriptionIds: ['s-nasa'] } });
    await act(async () => screen.getByRole('button').click());
}

describe('FiledIn', () => {
    test('says nothing before a follow, nor for a feed followed earlier', () => {
        show([nasa]);

        expect(document.querySelectorAll('.discover-filed').length).toBe(0);
    });

    test('names the topic at once, then the category the feed went into, in its color', async () => {
        show();
        await follow();

        expect(filed()?.textContent).toBe('In Science');

        await act(async () => api.release());
        await waitFor(() => expect(filed()?.textContent).toBe('In Design'));
        expect(filed()?.querySelector<HTMLElement>('.field-dot')?.style.background).toBe('var(--color-field-sky)');
    });

    test('stays out where it does not fit, and the time keeps its place', async () => {
        width = { text: 140, place: 100 };
        show();
        await follow();

        expect(filed()?.hasAttribute('data-out')).toBe(true);
        await act(async () => api.release());
        await waitFor(() => expect(filed()?.textContent).toBe('In Design'));
    });
});
