// After the last line of an article: whether the reader wants more from its feed, and once they follow it, that they do and
// where it went.

import '../../../../helpers/popover';
import { withDom } from '../../../../helpers/dom';
import type { CategoryListResponse, GuestFeedSummary, Subscription } from '@frontpage/shared';
import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { WantMore } from '../../../../../src/app/(app)/discover/_components/want-more';
import { DEVICE_REDUCES_MOTION } from '../../../../../src/lib/preferences/reduced-motion';
import { stubApi, type ApiStub } from '../../../../helpers/api';
import { resetMedia, setMedia } from '../../../../helpers/media';
import { CATEGORY_LIST, PREFERENCES, ReaderScreen, subscription } from '../../../../helpers/reader';

withDom();

const NASA: GuestFeedSummary = { id: 'f-nasa', title: 'NASA', slug: 'nasa', categoryId: 'science', siteUrl: null, iconUrl: null, description: 'Space.', isFailing: false };
const PACE = 'About 3 articles a day';
const SCIENCE = { id: 'c-science', slug: 'science', name: 'Science', color: 'rose', position: 2, pinPosition: null, layout: null, unread: 0 } as const;

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
    setMedia(DEVICE_REDUCES_MOTION, true);
});

afterEach(() => {
    api.restore();
    resetMedia();
});

function show(followed: Subscription[] = [], pace: string | null = PACE, categories: CategoryListResponse = CATEGORY_LIST) {
    render(
        <ReaderScreen lists={{ categories, subscriptions: { subscriptions: followed }, preferences: PREFERENCES }}>
            <WantMore feed={NASA} pace={pace} />
        </ReaderScreen>,
    );
}

// What shows: the words that wait keep their place, unseen.
function seen() {
    return [...document.querySelectorAll('section h2 > span, section [data-note] > span')].filter((line) => !line.classList.contains('invisible')).map((line) => line.textContent);
}

describe('WantMore', () => {
    test('asks, with how often the feed posts', () => {
        show();

        expect(seen()).toEqual(['Want More from NASA?', PACE]);
        expect(screen.getByRole('region', { name: 'Follow NASA' })).toBeTruthy();
    });

    test('a press turns the question into the answer at once, naming the category it goes to', async () => {
        const categories = { ...CATEGORY_LIST, categories: [...CATEGORY_LIST.categories, SCIENCE] };

        api.answer('POST', '/api/subscriptions/catalogue', { held: true, body: { subscriptions: [{ ...subscription('s1', 'f-nasa', 'NASA', 'c-science'), createdAt: new Date().toISOString() }], newCategoryIds: ['c-science'], newSubscriptionIds: ['s1'] } });
        api.answer('GET', '/api/categories', { body: categories });
        show();
        await act(async () => screen.getByRole('button', { name: /^Follow/ }).click());

        expect(seen()).toEqual(['You’re Following NASA', 'In Science']);

        await act(async () => api.release());
        await waitFor(() => expect(document.querySelector<HTMLElement>('.field-dot')?.style.background).toBe('var(--color-field-rose)'));
        expect(seen()).toEqual(['You’re Following NASA', 'In Science']);
    });

    test("a feed followed before: it says so from the start, with the reader's own category and its color", () => {
        show([subscription('s1', 'f-nasa', 'NASA', 'design')]);

        expect(seen()).toEqual(['You’re Following NASA', 'In Design']);
        expect(document.querySelector<HTMLElement>('.field-dot')?.style.background).toBe('var(--color-field-sky)');
    });

    test('no pace known: the question alone', () => {
        show([], null);

        expect(seen()).toEqual(['Want More from NASA?', '']);
    });
});
