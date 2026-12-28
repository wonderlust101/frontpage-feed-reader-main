// The Follow button as a reader meets it: its words and name, every copy of it in step, the question before leaving a feed
// followed earlier, and what focus and motion do.

import '../../../helpers/popover';
import { nameIgnoringSpaces, withDom } from '../../../helpers/dom';
import type { Subscription } from '@frontpage/shared';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { FollowButton } from '../../../../src/app/(app)/_components/follow-button';
import { DEVICE_REDUCES_MOTION } from '../../../../src/lib/preferences/reduced-motion';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { resetMedia, setMedia } from '../../../helpers/media';
import { CATEGORY_LIST, PREFERENCES, ReaderScreen, shownToast, subscription } from '../../../helpers/reader';

const FOLLOW = '/api/subscriptions/catalogue';
const UNDO = '/api/subscriptions/delete';

const FEED = { id: 'f-nasa', title: 'NASA' };

const originalAnimate = HTMLElement.prototype.animate;

withDom();

let api: ApiStub;
let pops: string[];

beforeEach(() => {
    api = stubApi();
    api.answer('GET', '/api/categories', ...Array.from({ length: 5 }, () => ({ body: CATEGORY_LIST })));
    pops = [];
    HTMLElement.prototype.animate = function (this: HTMLElement) {
        pops.push(this.textContent ?? '');

        return {} as Animation;
    };
});

afterEach(() => {
    resetMedia();
    HTMLElement.prototype.animate = originalAnimate;
    // Last: it throws when a request had no answer planned.
    api.restore();
});

function nasa(createdAt = new Date().toISOString()): Subscription {
    return { ...subscription('s-nasa', 'f-nasa', 'NASA', 'design'), createdAt };
}

// `followed`: the reader's feeds as the page loads.
function show(followed: Subscription[] = [], copies = 1) {
    render(
        <ReaderScreen lists={{ categories: CATEGORY_LIST, subscriptions: { subscriptions: followed }, preferences: PREFERENCES }}>
            {Array.from({ length: copies }, (_, index) => <FollowButton key={index} feed={FEED} />)}
        </ReaderScreen>,
    );
}

function posts() {
    return api.requests.filter((request) => request.method === 'POST').map((request) => request.path);
}

function buttons(name: string) {
    return screen.queryAllByRole('button', { name: nameIgnoringSpaces(name) });
}

function button(name: string) {
    return screen.getByRole('button', { name: nameIgnoringSpaces(name) });
}

describe('FollowButton', () => {
    test('says Following before the answer, on every copy, and keeps the focus', async () => {
        api.answer('POST', FOLLOW, { held: true, body: { subscriptions: [nasa()], newCategoryIds: [] } });
        show([], 2);

        const [first] = buttons('Follow NASA');

        first?.focus();
        await act(async () => first?.click());

        expect(buttons('Following NASA')).toHaveLength(2);
        expect(document.activeElement).toBe(first ?? null);

        await act(async () => api.release());
        await waitFor(() => expect(buttons('Following NASA')).toHaveLength(2));
        expect(shownToast()).toBeNull();
    });

    test('a second press undoes it without a question', async () => {
        api.answer('POST', FOLLOW, { body: { subscriptions: [nasa()], newCategoryIds: [] } });
        api.answer('POST', UNDO, { body: { undo: null } });
        show();

        await act(async () => fireEvent.click(button('Follow NASA')));
        await act(async () => fireEvent.click(button('Following NASA')));

        expect(buttons('Follow NASA')).toHaveLength(1);
        expect(screen.queryByRole('button', { name: 'Unsubscribe' })).toBeNull();
        await waitFor(() => expect(api.requests.some((request) => request.path === UNDO)).toBe(true));
        expect(shownToast()).toBeNull();
    });

    test('a feed followed earlier asks first, and turns back only once the reader confirms', async () => {
        api.answer('POST', UNDO, { body: { undo: null } });
        show([nasa('2026-11-01T00:00:00.000Z')]);

        await act(async () => fireEvent.click(button('Following NASA')));
        expect(buttons('Following NASA')).toHaveLength(1);
        expect(api.requests).toHaveLength(0);

        await act(async () => screen.getByRole('button', { name: 'Unsubscribe' }).click());
        await waitFor(() => expect(buttons('Follow NASA')).toHaveLength(1));
        await waitFor(() => expect(shownToast()?.lead).toBe('Unsubscribed'));
    });

    test('gives the focus back to the button after the question, answered or not', async () => {
        api.answer('POST', UNDO, { body: { undo: null } });
        show([nasa('2026-11-01T00:00:00.000Z')]);

        // Pressed without taking the focus, as Safari does it.
        await act(async () => fireEvent.click(button('Following NASA')));
        await act(async () => screen.getByRole('button', { name: 'Cancel' }).click());
        await waitFor(() => expect(document.activeElement).toBe(button('Following NASA')));

        await act(async () => fireEvent.click(button('Following NASA')));
        await act(async () => screen.getByRole('button', { name: 'Unsubscribe' }).click());
        await waitFor(() => expect(buttons('Follow NASA')).toHaveLength(1));
        await waitFor(() => expect(document.activeElement).toBe(button('Follow NASA')));
        await waitFor(() => expect(shownToast()?.lead).toBe('Unsubscribed'));
    });

    test('Follow pressed while the unsubscribe is on its way waits for it', async () => {
        api.answer('POST', UNDO, { held: true, body: { undo: null } });
        api.answer('POST', FOLLOW, { body: { subscriptions: [nasa()], newCategoryIds: [] } });
        show([nasa('2026-11-01T00:00:00.000Z')]);

        await act(async () => fireEvent.click(button('Following NASA')));
        await act(async () => screen.getByRole('button', { name: 'Unsubscribe' }).click());
        await waitFor(() => expect(buttons('Follow NASA')).toHaveLength(1));
        await act(async () => button('Follow NASA').click());
        expect(buttons('Following NASA')).toHaveLength(1);
        expect(posts()).toEqual([UNDO]);

        await act(async () => api.release());
        await waitFor(() => expect(posts()).toEqual([UNDO, FOLLOW]));
        expect(buttons('Following NASA')).toHaveLength(1);
    });

    test('closing the error toast from inside gives the focus back to the button', async () => {
        api.answer('POST', FOLLOW, { status: 500, body: { error: { code: 'internal_error', message: '', retryable: true } } });
        show();

        // Safari doesn't focus a button that is clicked.
        await act(async () => fireEvent.click(button('Follow NASA')));
        await waitFor(() => expect(shownToast()?.lead).toBe('Couldn’t Follow'));
        expect(document.activeElement).not.toBe(button('Follow NASA'));

        act(() => shownToast()?.refocus?.());

        expect(document.activeElement).toBe(button('Follow NASA'));
    });

    // Two words in one cell: the button is as wide as the longer one, whatever the font and spacing.
    test('holds both words, and a screen reader hears only the one that shows', () => {
        show();

        const words = [...button('Follow NASA').querySelectorAll('[class*="grid-area"]')];

        expect(words.map((word) => [word.textContent, word.getAttribute('aria-hidden')])).toEqual([['Following', 'true'], ['Follow', null]]);
    });

    test('pops when it changes, not when it asks, and never with reduced motion', async () => {
        api.answer('POST', FOLLOW, { held: true, body: { subscriptions: [nasa()], newCategoryIds: [] } });
        show();

        await act(async () => button('Follow NASA').click());
        expect(pops).toHaveLength(1);

        act(() => setMedia(DEVICE_REDUCES_MOTION, true));
        await act(async () => button('Following NASA').click());
        expect(pops).toHaveLength(1);

        // Followed again, so the held answer settles it.
        await act(async () => button('Follow NASA').click());
        await act(async () => api.release());
        await waitFor(() => expect(buttons('Following NASA')).toHaveLength(1));
    });

    test('does not pop for the question', async () => {
        show([nasa('2026-11-01T00:00:00.000Z')]);

        await act(async () => button('Following NASA').click());

        expect(pops).toEqual([]);
    });
});
