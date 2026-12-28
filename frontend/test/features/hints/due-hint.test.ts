// Who shows: never two at once. A tour under way first, then the front page's offer, the email notice, another note, a tip.

import { describe, expect, test } from 'bun:test';
import { HINTS, type Hint } from '@frontpage/shared';
import { dueHint } from '../../../src/features/hints/due-hint';
import type { TourState } from '../../../src/features/hints/tour-state';
import type { HintPage } from '../../../src/features/hints/tour-steps';

const CONTROLS: Partial<Record<HintPage, string[]>> = {
    'front-page': ['story-dot', 'category-menu', 'search'],
    article: ['reading-settings', 'article-menu'],
    subscriptions: ['select-feeds'],
};

const PAUSED: TourState = { kind: 'paused', page: 'front-page', step: 1 };
const SUBSCRIPTIONS_PAUSED: TourState = { kind: 'paused', page: 'subscriptions', step: 0 };

// A new reader with feeds, on `page`, with nothing going on.
function due(page: HintPage, more: Partial<Parameters<typeof dueHint>[0]> = {}) {
    return dueHint({ verify: null, tour: { kind: 'idle' }, seen: [], page, feeds: 15, controls: CONTROLS[page] ?? [], hasJob: false, ...more });
}

describe('one at a time', () => {
    const showing: TourState[] = [
        { kind: 'running', page: 'front-page', step: 0 },
        { kind: 'asking', next: 'article' },
        { kind: 'stopped' },
        { kind: 'goodbye', page: 'subscriptions' },
    ];

    test('while a tour shows, no offer and no tip does, on any page', () => {
        for (const tour of showing)
            expect((['front-page', 'article', 'discover', 'add-feed'] as const).map((page) => due(page, { tour }))).toEqual(['tour', 'tour', 'tour', 'tour']);
    });

    test('a tour that shows goes before Verify your email, so Take the Tour always does something', () => {
        expect(showing.map((tour) => due('front-page', { verify: 'up', tour }))).toEqual(['tour', 'tour', 'tour', 'tour']);
    });

    test('once it has been up, Verify your email goes before an offer, the note of a tour left halfway, and a tip', () => {
        expect((['front-page', 'article', 'subscriptions', 'category'] as const).map((page) => due(page, { verify: 'up' }))).toEqual(['verify', 'verify', 'verify', 'verify']);
        expect(due('front-page', { verify: 'up', tour: PAUSED })).toBe('verify');
    });
});

describe('Verify your email, new to the reader', () => {
    test('waits for the front page’s offer, and is there at once for a reader who gets none', () => {
        expect(due('front-page', { verify: 'new' })).toBe('offer');
        expect(due('front-page', { verify: 'new', seen: ['tour-front-page'] })).toBe('verify');
        expect(due('front-page', { verify: 'new', feeds: 0 })).toBe('verify');
        expect(due('front-page', { verify: 'new', controls: [] })).toBe('verify');
    });

    test('goes before the rest of a tour left halfway', () => {
        expect(due('front-page', { verify: 'new', tour: PAUSED })).toBe('verify');
    });

    test('holds nothing back on the other pages, as the reader has never seen it', () => {
        expect((['article', 'subscriptions', 'category'] as const).map((page) => due(page, { verify: 'new' }))).toEqual(['offer', 'offer', 'tip']);
    });

    test('doesn’t come up under the reader’s finger as they answer the offer', () => {
        expect(due('front-page', { verify: 'held' })).toBe('offer');
        expect(due('front-page', { verify: 'held', seen: ['tour-front-page'] })).toBeNull();
        expect(due('article', { verify: 'held' })).toBe('offer');
    });
});

describe('the offer', () => {
    test('shows the first time a new reader opens one of the three pages', () => {
        expect((['front-page', 'article', 'subscriptions'] as const).map((page) => due(page))).toEqual(['offer', 'offer', 'offer']);
    });

    test('never comes back once seen, and says nothing about the other pages', () => {
        expect(due('front-page', { seen: ['tour-front-page'] })).toBeNull();
        expect(due('article', { seen: ['tour-front-page'] })).toBe('offer');
    });

    test('the front page needs a feed, Subscriptions two', () => {
        expect([0, 1].map((feeds) => due('front-page', { feeds }))).toEqual([null, 'offer']);
        expect([1, 2].map((feeds) => due('subscriptions', { feeds }))).toEqual([null, 'offer']);
        expect(due('article', { feeds: 0 })).toBe('offer');
    });

    test('is not made when none of its controls are there', () => {
        expect(due('article', { controls: ['search'] })).toBeNull();
    });

    test('is not made on Subscriptions to a reader who came to do a job, but the rest is as always', () => {
        expect(due('subscriptions', { hasJob: true })).toBeNull();
        expect(due('subscriptions', { hasJob: true, tour: SUBSCRIPTIONS_PAUSED })).toBe('resume');
        expect(due('front-page', { hasJob: true })).toBe('offer');
        expect(due('category', { hasJob: true })).toBe('tip');
    });
});

describe('a tour left halfway', () => {
    test('waits on its own page, also when that tour was seen before', () => {
        expect(due('front-page', { tour: PAUSED })).toBe('resume');
        expect(due('front-page', { tour: PAUSED, seen: ['tour-front-page'] })).toBe('resume');
    });

    test('can be finished on Subscriptions also with fewer feeds than its offer needs', () => {
        expect(due('subscriptions', { feeds: 1, tour: SUBSCRIPTIONS_PAUSED })).toBe('resume');
    });

    test('does not follow the reader into an article, nor is another tour offered there', () => {
        expect(due('article', { tour: PAUSED })).toBeNull();
    });

    test('has nothing to finish when the steps left are not on the page', () => {
        expect(due('front-page', { tour: PAUSED, controls: ['story-dot'] })).toBeNull();
    });

    test('leaves room for a tip elsewhere', () => {
        expect(due('category', { tour: PAUSED })).toBe('tip');
    });
});

describe('a tip', () => {
    const places: [HintPage, Hint][] = [['discover', 'tip-discover'], ['category', 'tip-category'], ['feed', 'tip-feed'], ['add-feed', 'tip-add-feed']];

    test('shows the first time each of the four places opens, and never again', () => {
        for (const [page, hint] of places) {
            expect(due(page)).toBe('tip');
            expect(due(page, { seen: HINTS.filter((other) => other !== hint) })).toBe('tip');
            expect(due(page, { seen: [hint] })).toBeNull();
        }
    });
});

test('a reader who has seen everything sees nothing', () => {
    const pages: HintPage[] = ['front-page', 'article', 'subscriptions', 'discover', 'category', 'feed', 'add-feed'];

    expect(pages.map((page) => due(page, { seen: HINTS }))).toEqual(pages.map(() => null));
});
