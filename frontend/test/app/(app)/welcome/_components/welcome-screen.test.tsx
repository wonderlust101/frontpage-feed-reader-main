// What the welcome saves as a reader uses it: Follow sends every ticked feed once and has the front page's list ready before
// it leaves; Skip is saved first; a failure of either keeps the reader, and their picks, where they are.

import { withDom } from '../../../../helpers/dom';
import { MAX_CATEGORIES, MAX_SUBSCRIPTIONS, type ItemListResponse, type PreferencesResponse, type SubscriptionListResponse } from '@frontpage/shared';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { useEffect } from 'react';
import { WelcomeScreen } from '../../../../../src/app/(app)/welcome/_components/welcome-screen';
import { endOpening } from '../../../../../src/features/welcome/front-page-opening';
import { NO_PICKS, type Picks } from '../../../../../src/features/welcome/picks';
import { clearPicks, readOwnPicks, writePicks } from '../../../../../src/features/welcome/picks-cookie';
import { itemsKey, PREFERENCES_KEY, SUBSCRIPTIONS_KEY } from '../../../../../src/lib/query/keys';
import { stubApi, type ApiStub, type StubAnswer } from '../../../../helpers/api';
import { smallDiscover } from '../../../../helpers/small-discover';
import { followAddress, navigations, trackNavigations } from '../../../../helpers/navigation';
import { CATEGORY_LIST, PREFERENCES, ReaderScreen, subscription, SUBSCRIPTION_LIST } from '../../../../helpers/reader';

withDom();

const SAM = 'reader-a';
const TODAY = smallDiscover();
const FEED_ME: Picks = { ...NO_PICKS, moods: ['feed-me'] };
const NO_FEEDS: SubscriptionListResponse = { subscriptions: [] };
const FOLLOWED = { subscriptions: [subscription('s-1', 'id-of-food-cooking-1', 'Food 1', 'food')], newCategoryIds: ['food'], newSubscriptionIds: ['s-1'] };
const FRONT_PAGE: ItemListResponse = { items: [], nextCursor: null, asOf: '2026-12-27T20:00:00.000Z', hasPictures: null };
const OFFLINE_REASON = 'Frontpage isn’t answering right now. Try again in a few minutes.';

let api: ApiStub;
let client: QueryClient;
let endAddress: () => void;

beforeEach(() => {
    api = stubApi();
    trackNavigations();
    window.history.replaceState(null, '', '/welcome');
    endAddress = followAddress();
});

afterEach(() => {
    endAddress();
    endOpening();
    window.history.replaceState(null, '', '/');
    document.cookie = clearPicks();
    api.restore();
});

function Client() {
    const own = useQueryClient();

    useEffect(() => {
        client = own;
    });

    return null;
}

interface Start { picks?: Picks; subscriptions?: SubscriptionListResponse; discover?: typeof TODAY | null }

function open({ picks = FEED_ME, subscriptions = NO_FEEDS, discover = TODAY }: Start = {}) {
    document.cookie = writePicks(picks, SAM);

    return render(
        <ReaderScreen lists={{ categories: CATEGORY_LIST, subscriptions, preferences: PREFERENCES }}>
            <Client />
            <WelcomeScreen userId={SAM} readerName="Sam" discover={discover} startingPicks={NO_PICKS} />
        </ReaderScreen>,
    );
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });

// Page 2, once its buttons have had their rest after the turn.
async function toFeeds() {
    fireEvent.click(button('See My Feeds'));
    await act(async () => new Promise((resolve) => setTimeout(resolve, 310)));
}

function answerFollow(...answers: StubAnswer[]) {
    api.answer('POST', '/api/subscriptions/catalogue', ...answers);
}

// What the front page is made ready with.
function answerFrontPage(seen: StubAnswer = {}) {
    api.answer('GET', '/api/categories', { body: CATEGORY_LIST });
    api.answer('GET', '/api/items', { body: FRONT_PAGE });
    api.answer('PATCH', '/api/preferences', seen);
}

const sent = (path: string) => api.requests.filter((request) => request.path === path && request.method !== 'GET').map((request) => request.body);

const hasSeen = () => client.getQueryData<PreferencesResponse>(PREFERENCES_KEY)?.preferences.seen.includes('welcome');

describe('Follow', () => {
    test('sends every ticked feed once, also on a double press, and leaves with the list ready and the picks forgotten', async () => {
        answerFollow({ body: FOLLOWED });
        answerFrontPage();
        open();
        await toFeeds();

        fireEvent.click(button('Follow 6 Feeds'));
        fireEvent.click(button(/Following/));

        await waitFor(() => expect(navigations).toEqual(['/all']));

        const ids = ['food-cooking', 'health-wellness'].flatMap((id) => [1, 2, 3].map((rank) => TODAY.categories.find((category) => category.id === id)!.feeds[rank - 1]!.id));

        expect(sent('/api/subscriptions/catalogue')).toEqual([{ feedIds: ids }]);
        expect(client.getQueryData<SubscriptionListResponse>(SUBSCRIPTIONS_KEY)?.subscriptions.map((entry) => entry.id)).toEqual(['s-1']);
        expect(client.getQueryData(itemsKey({ kind: 'all' }))).toMatchObject({ pages: [FRONT_PAGE] });
        expect(readOwnPicks(SAM)).toEqual(NO_PICKS);
        expect(hasSeen()).toBe(true);
    });

    test('never shows the empty list a skipped front page left behind', async () => {
        answerFollow({ body: FOLLOWED });
        api.answer('GET', '/api/categories', { body: CATEGORY_LIST });
        api.answer('PATCH', '/api/preferences', {});
        // Its request fails: the front page then starts from a list of its own, not from the old one.
        api.answer('GET', '/api/items', { status: 400 });
        open();
        client.setQueryData(itemsKey({ kind: 'all' }), { pages: [FRONT_PAGE], pageParams: [null] });
        await toFeeds();
        fireEvent.click(button('Follow 6 Feeds'));

        await waitFor(() => expect(navigations).toEqual(['/all']));
        expect(client.getQueryData(itemsKey({ kind: 'all' }))).toBeUndefined();
    });

    test('a failure says why and keeps the picks; Try Again sends it again, and closing it focuses Follow', async () => {
        answerFollow({ status: 503, body: { error: { code: 'unavailable', message: '', retryable: true } } }, { networkError: true });
        api.answer('GET', '/api/subscriptions', { body: NO_FEEDS });
        open();
        await toFeeds();
        await act(async () => void fireEvent.click(button('Follow 6 Feeds')));

        const alert = await screen.findByRole('alert');

        expect(alert.textContent).toContain('Couldn’t Follow Those Feeds');
        expect(alert.textContent).toContain('That’s a hiccup on our side.');
        expect(readOwnPicks(SAM)).toEqual(FEED_ME);

        await act(async () => void fireEvent.click(button('Try Again')));

        await waitFor(() => expect(screen.getByRole('alert').textContent).toContain(OFFLINE_REASON));
        expect(sent('/api/subscriptions/catalogue')).toHaveLength(2);

        fireEvent.click(button('Close'));

        expect(document.activeElement === button('Follow 6 Feeds')).toBe(true);
        expect(navigations).toEqual([]);
        expect(hasSeen()).toBe(false);
    });

    test.each([
        ['subscription_limit_reached', `${MAX_SUBSCRIPTIONS} feeds is the limit.`],
        ['category_limit_reached', `${MAX_CATEGORIES} categories is the limit.`],
    ])('a limit is named (%s)', async (code, words) => {
        answerFollow({ status: 409, body: { error: { code, message: '', retryable: false } } });
        open();
        await toFeeds();
        await act(async () => void fireEvent.click(button('Follow 6 Feeds')));

        expect((await screen.findByRole('alert')).textContent).toContain(words);
    });

    test('still leaves when only "seen" could not be saved: with feeds, the welcome is not due', async () => {
        answerFollow({ body: FOLLOWED });
        answerFrontPage({ networkError: true });
        open();
        await toFeeds();
        fireEvent.click(button('Follow 6 Feeds'));

        await waitFor(() => expect(navigations).toEqual(['/all']));
    });
});

describe('Skip for Now', () => {
    test('saves that the welcome was seen before it leaves, and keeps the picks', async () => {
        api.answer('PATCH', '/api/preferences', { held: true });
        open();
        await act(async () => void fireEvent.click(button('Skip for Now')));

        expect(sent('/api/preferences')).toEqual([{ seen: ['welcome'] }]);
        expect(navigations).toEqual([]);

        await act(async () => api.release());

        await waitFor(() => expect(navigations).toEqual(['/all']));
        expect(readOwnPicks(SAM)).toEqual(FEED_ME);
    });

    test('works when the feeds could not be loaded', async () => {
        api.answer('PATCH', '/api/preferences', {});
        open({ discover: null });
        fireEvent.click(button('Skip for Now'));

        await waitFor(() => expect(navigations).toEqual(['/all']));
    });

    test('when it cannot be saved, the reader stays and sees why, and Try Again saves it', async () => {
        api.answer('PATCH', '/api/preferences', { networkError: true }, {});
        open();
        await act(async () => void fireEvent.click(button('Skip for Now')));

        expect((await screen.findByRole('alert')).textContent).toContain(OFFLINE_REASON);
        expect(navigations).toEqual([]);
        expect(hasSeen()).toBe(false);

        await act(async () => void fireEvent.click(button('Try Again')));
        await waitFor(() => expect(navigations).toEqual(['/all']));
    });
});

describe('a welcome that Next draws from memory', () => {
    test('starts with this browser\'s picks, not the ones the server knew', () => {
        open({ picks: { ...NO_PICKS, moods: ['teach-me'] } });

        expect(screen.getByRole<HTMLInputElement>('checkbox', { name: /Teach Me Something/ }).checked).toBe(true);
    });

    test('goes on to the front page when the reader has feeds by now', () => {
        let sentTo = '';

        try {
            open({ subscriptions: SUBSCRIPTION_LIST });
        } catch (error) {
            sentTo = (error as { digest: string }).digest;
        }

        expect(sentTo).toContain(';/all;');
    });
});
