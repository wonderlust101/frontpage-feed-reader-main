// What a topic finds in Add Feed: up to four feeds in a list, each with its line and Follow, the way on to Discover, and
// what shows (and is read out) while they load, when none match and when they can't be read.

import '../../../helpers/navigation';
import { nameIgnoringSpaces, withDom } from '../../../helpers/dom';
import type { GuestFeedSummary } from '@frontpage/shared';
import { act, createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { SAY_AFTER_MS, TopicResults } from '../../../../src/app/(app)/_components/topic-results';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { announced, CATEGORY_LIST, PREFERENCES, ReaderScreen, subscription } from '../../../helpers/reader';

const NOTHING_FOUND = 'We couldn’t find that on Discover. If you know the site’s address, paste it here.';
const COULDNT_LOAD = 'Discover couldn’t be loaded. A site’s address still works.';
const FEEDS = [
    feed('Bon Appétit', 'food-cooking'),
    feed('Smitten Kitchen', 'food-cooking'),
    feed('Budget Bytes', 'food-cooking'),
    feed('Minimalist Baker', 'food-cooking'),
    feed('RecipeTin Eats', 'food-cooking'),
    feed('NASA', 'science'),
];
const WEEK = {
    total: { items: 0, unread: 0 },
    categories: [],
    feeds: [
        { feedId: 'Bon Appétit', categoryId: 'food-cooking', items: 90, unread: 14 },
        { feedId: 'Smitten Kitchen', categoryId: 'food-cooking', items: 9, unread: 0 },
        { feedId: 'NASA', categoryId: 'science', items: 80, unread: 3 },
    ],
};

withDom();

let api: ApiStub;
let left: number;

beforeEach(() => {
    api = stubApi();
    left = 0;
});

afterEach(() => api.restore());

function feed(title: string, categoryId: string): GuestFeedSummary {
    return { id: title, title, slug: title, categoryId, siteUrl: null, iconUrl: null, description: '', isFailing: false };
}

function answerAll() {
    api.answer('GET', '/api/guest/feeds', { body: { feeds: FEEDS } });
    api.answer('GET', '/api/guest/items/counts', { body: WEEK });
}

async function show(text: string, followed: string[] = []) {
    const subscriptions = followed.map((title) => subscription(`s-${title}`, title, title, 'design'));
    const screenFor = (typed: string) => (
        <ReaderScreen lists={{ categories: CATEGORY_LIST, subscriptions: { subscriptions }, preferences: PREFERENCES }}>
            <TopicResults text={typed} onLeave={() => left++} />
        </ReaderScreen>
    );
    const view = render(screenFor(text));

    await act(async () => new Promise((resolve) => setTimeout(resolve, 5)));

    return { type: (next: string) => view.rerender(screenFor(next)) };
}

const list = () => screen.getByRole('list', { name: 'On Discover' });
const rows = () => within(list()).getAllByRole('listitem');
const names = () => rows().map((row) => row.querySelector('strong')?.textContent);
const seeMore = () => screen.getByRole<HTMLAnchorElement>('link', { name: 'See More on Discover' });

describe('TopicResults', () => {
    test('four feeds at most, each with its category, how often it posts, and Follow', async () => {
        answerAll();
        await show('cooking');

        expect(names()).toEqual(['Bon Appétit', 'Smitten Kitchen', 'RecipeTin Eats', 'Minimalist Baker']);
        expect(rows()[0]?.textContent).toContain('Food & Cooking · About 2 a day');
        expect(rows()[1]?.textContent).toContain('Food & Cooking · Now and then');
        expect(screen.getAllByRole('button').map((button) => button.textContent?.includes('Follow'))).toEqual([true, true, true, true]);
        expect(screen.getByRole('button', { name: nameIgnoringSpaces('Follow Bon Appétit') })).toBeTruthy();
    });

    test('a feed already followed says Following', async () => {
        answerAll();
        await show('nasa', ['NASA']);

        expect(screen.getByRole('button', { name: nameIgnoringSpaces('Following NASA') })).toBeTruthy();
    });

    test('See More opens Discover at the best match’s category, and the dialog goes; a click for a new tab leaves it', async () => {
        answerAll();
        await show('nasa');

        expect(seeMore().getAttribute('href')).toBe('/discover?category=science');

        const newTab = createEvent.click(seeMore(), { ctrlKey: true });

        newTab.preventDefault();
        fireEvent(seeMore(), newTab);
        expect(left).toBe(0);

        fireEvent.click(seeMore());
        expect(left).toBe(1);
    });

    test('nothing found: the ticket’s sentence, and Discover itself', async () => {
        answerAll();
        await show('kubernetes');

        expect(screen.getByText(NOTHING_FOUND)).toBeTruthy();
        expect(screen.queryByRole('list')).toBeNull();
        expect(seeMore().getAttribute('href')).toBe('/discover');
    });

    test('while the feeds load, a line says so and nothing is read out', async () => {
        api.answer('GET', '/api/guest/feeds', { held: true, body: { feeds: FEEDS } });
        api.answer('GET', '/api/guest/items/counts', { body: WEEK });
        await show('cooking');
        await act(async () => new Promise((resolve) => setTimeout(resolve, SAY_AFTER_MS + 50)));

        expect(screen.queryByRole('list')).toBeNull();
        expect(screen.queryByRole('link')).toBeNull();
        expect(screen.queryByText(NOTHING_FOUND)).toBeNull();
        expect(announced()).toBe('');
        expect(screen.getByText('Loading Discover…')).toBeTruthy();

        await act(async () => api.release());
        await waitFor(() => expect(names()).toHaveLength(4));
    });

    test('feeds that can’t be read: says so, read out, and Try Again brings them', async () => {
        const gone = { status: 500, body: { error: { code: 'internal_error', message: '', retryable: true } } };

        api.answer('GET', '/api/guest/feeds', gone, { held: true, body: { feeds: FEEDS } });
        api.answer('GET', '/api/guest/items/counts', { body: WEEK });
        await show('cooking');

        expect(screen.getByText(COULDNT_LOAD)).toBeTruthy();
        expect(screen.queryByText(NOTHING_FOUND)).toBeNull();
        expect(api.requests.filter((request) => request.path === '/api/guest/feeds')).toHaveLength(1);
        await waitFor(() => expect(announced()).toBe(COULDNT_LOAD), { timeout: SAY_AFTER_MS + 1000 });

        const again = screen.getByRole('button', { name: /Try Again/ });

        again.focus();
        await act(async () => fireEvent.click(again));
        // It stays, busy, with the focus it has.
        expect(document.activeElement === again).toBe(true);

        await act(async () => api.release());
        await waitFor(() => expect(names()).toHaveLength(4), { timeout: 3000 });
    });

    test('how often they post is asked once, and its line does without when that fails', async () => {
        api.answer('GET', '/api/guest/feeds', { body: { feeds: FEEDS } });
        api.answer('GET', '/api/guest/items/counts', { status: 500, body: { error: { code: 'internal_error', message: '', retryable: true } } });
        await show('nasa');

        const [nasa] = rows();

        expect(nasa?.textContent).toContain('Science');
        // Only its place is kept.
        expect(nasa && within(nasa).getByText('· About 2 a day').className).toContain('invisible');
    });

    test('the number of feeds is read out once the reader stops typing', async () => {
        answerAll();

        const { type } = await show('coo');

        type('cooking');
        expect(announced()).toBe('');
        await waitFor(() => expect(announced()).toBe('4 feeds on Discover.'), { timeout: SAY_AFTER_MS + 1000 });

        type('nasa');
        await waitFor(() => expect(announced()).toBe('1 feed on Discover.'), { timeout: SAY_AFTER_MS + 1000 });

        type('kubernetes');
        await waitFor(() => expect(announced()).toBe(NOTHING_FOUND), { timeout: SAY_AFTER_MS + 1000 });
    });

    test('a follow keeps the row where it is and the focus on its button', async () => {
        answerAll();
        api.answer('GET', '/api/categories', { body: CATEGORY_LIST });
        api.answer('POST', '/api/subscriptions/catalogue', { body: { subscriptions: [subscription('s-new', 'Smitten Kitchen', 'Smitten Kitchen', 'design')], newCategoryIds: [], newSubscriptionIds: ['s-new'] } });
        await show('cooking');

        const button = screen.getByRole('button', { name: nameIgnoringSpaces('Follow Smitten Kitchen') });

        button.focus();
        await act(async () => fireEvent.click(button));

        expect(names()[1]).toBe('Smitten Kitchen');
        expect(button.textContent).toContain('Following');
        expect(document.activeElement === button).toBe(true);
    });
});
