// The tour across its pages: doing a step or pressing Next, the questions in between, every way to stop, and what waits.

import { bubble, bubbleSays, bubbleTitle, hideTour, opened, openPage, press, saved, settle, showTour, STORY, use, type FakePage } from '../../../helpers/tour';
import { navigations } from '../../../helpers/navigation';
import { withDom } from '../../../helpers/dom';
import type { Hint } from '@frontpage/shared';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, jest, spyOn, test } from 'bun:test';
import { useTour } from '../../../../src/app/(app)/_hooks/use-tour';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { resetMedia, setMedia } from '../../../helpers/media';
import { CATEGORY_LIST, PREFERENCES, subscription, SUBSCRIPTION_LIST } from '../../../helpers/reader';

withDom();

let api: ApiStub;

const STEP_DONE_MS = 1400;
const STOPPED_MS = 6000;

// The stops after the article.
const ALL_BUT_READING: Hint[] = ['tip-discover', 'tour-subscriptions'];

const text = () => bubble()?.textContent ?? '';
const later = (ms: number) => act(() => Bun.sleep(ms));

function TakeTheTour() {
    const { takeTour } = useTour();

    return <button type="button" onClick={takeTour}>Take the Tour</button>;
}

beforeEach(() => {
    showTour();
    navigations.length = 0;
    api = stubApi();
    api.answer('PATCH', '/api/preferences', ...Array.from({ length: 5 }, () => ({ body: PREFERENCES })));
});

afterEach(() => {
    hideTour();
    resetMedia();
    api.restore();
});

describe('a page’s steps', () => {
    test('Next goes from one to the next, each with its number', async () => {
        await openPage('/all');
        await press('Show Me Around');
        // The first tour in this file: the guide's code is still on its way.
        await waitFor(() => expect(text()).toContain('This Dot Means New'));
        expect(text()).toContain('1 of 3');
        expect(document.activeElement === bubble()).toBe(true);

        await press('Next');
        expect(text()).toContain('Tidy Your Categories');
        expect(text()).toContain('2 of 3');

        await press('Next');
        expect(text()).toContain('Jump Anywhere');
        expect(text()).toContain('3 of 3');
        expect(saved(api)).toEqual([]);
    });

    test('on a phone the categories are behind the menu button, and the words are for a finger', async () => {
        setMedia('(pointer: coarse)', true);
        await openPage('/all', { isPhone: true });
        await press('Show Me Around');
        await press('Next');

        expect(text()).toContain('Find Your Categories');
        expect(text()).toContain('Tap here to see them all.');
    });

    test('a story that opens on its own site, in a new tab, does the first step as well', async () => {
        await openPage('/all');
        await press('Show Me Around');
        await act(async () => screen.getByRole('link', { name: 'On Its Own Site' }).click());
        expect(bubbleTitle()).toBe('Tidy Your Categories');

        await act(async () => screen.getByRole('link', { name: 'On Its Own Site' }).click());
        expect(bubbleTitle()).toBe('Tidy Your Categories');
    });

    test('doing the step says so for a moment, without taking the focus, and goes on by itself', async () => {
        await openPage('/all');
        await press('Show Me Around');
        await press('Next');
        await act(async () => screen.getByRole('button', { name: 'Search' }).focus());
        await use('category-actions');

        expect(bubbleTitle()).toBe('That’s It!');
        await waitFor(() => expect(bubbleSays()).toBe('That’s It!'));
        expect(document.activeElement?.textContent).toBe('Search');

        await later(STEP_DONE_MS + 50);
        expect(bubbleTitle()).toBe('Jump Anywhere');
        expect(document.activeElement === bubble()).toBe(true);
    });

    test('the step before stays while its menu is open again', async () => {
        await openPage('/all');
        await press('Show Me Around');
        await press('Next');
        await use('category-actions');
        act(() => screen.getByTestId('category-actions').showPopover());
        await later(STEP_DONE_MS + 50);

        expect(bubbleTitle()).toBe('Tidy Your Categories');
    });

    test('never goes on while the reader is typing, as in the new name of a category', async () => {
        await openPage('/all');
        await press('Show Me Around');
        await press('Next');
        await use('category-actions');
        await act(async () => screen.getByRole('textbox', { name: 'Name' }).focus());
        await later(STEP_DONE_MS + 50);

        expect(bubble()).toBeNull();
        expect(document.activeElement === screen.getByRole('textbox', { name: 'Name' })).toBe(true);

        await act(async () => screen.getByRole('textbox', { name: 'Name' }).blur());
        expect(bubbleTitle()).toBe('That’s It!');
        await later(STEP_DONE_MS + 50);
        expect(bubbleTitle()).toBe('Jump Anywhere');
    });

    test('nor to a step whose turn comes while the reader types: the only category, renamed with F2', async () => {
        const page = await openPage('/all');

        await press('Show Me Around');
        await press('Next');

        const field = screen.getByRole('textbox', { name: 'Name' });

        await act(async () => field.focus());
        await page.draw({ isRenaming: true });
        expect(bubbleTitle()).toBe('Tidy Your Categories');
        expect(document.activeElement === field).toBe(true);

        await page.draw({ isRenaming: false });
        await act(async () => field.blur());
        expect(text()).toContain('2 of 3');
        expect(bubbleTitle()).toBe('Tidy Your Categories');
    });

    test('a story that arrives after a tour began without one doesn’t throw it back to the first step', async () => {
        const page = await openPage('/all', { hasStories: false });

        await press('Show Me Around');
        expect(text()).toContain('1 of 2');
        expect(bubbleTitle()).toBe('Tidy Your Categories');

        await page.draw({ hasStories: true });
        expect(bubbleTitle()).toBe('Tidy Your Categories');
        expect(text()).toContain('2 of 3');
    });

    test('stays while Aa and ⋯ move from the article’s row to its bar, as the reader scrolls', async () => {
        const page = await openPage(STORY);

        await press('Show Me Around');
        await page.draw({ isBetweenBars: true });
        expect(bubbleTitle()).toBe('Make It Comfortable');

        await page.draw({ isBetweenBars: false });
        expect(bubbleTitle()).toBe('Make It Comfortable');
        expect(text()).toContain('1 of 2');
        expect(saved(api)).toEqual([]);
    });

    test('on an article the bubble stands left of its button, or under it where the title is in the way, not one of a page kept for Back', async () => {
        let title = new DOMRect(300, 400, 200, 120);
        const words = spyOn(Range.prototype, 'getBoundingClientRect').mockImplementation(function (this: Range) {
            return this.toString() === 'A Story' ? title : new DOMRect(0, 280, 700, 80);
        });

        try {
            await openPage(STORY);
            document.querySelector('main')!.insertAdjacentHTML('afterbegin', '<div style="display: none"><h1>Front Page</h1></div>');
            await press('Show Me Around');
            expect(bubbleTitle()).toBe('Make It Comfortable');
            expect(bubble()?.dataset.side).toBe('left');

            title = new DOMRect(300, 300, 390, 120);
            await act(async () => void window.dispatchEvent(new Event('resize')));
            expect(bubble()?.dataset.side).toBe('bottom');
        } finally {
            words.mockRestore();
            document.querySelector('main > div')?.remove();
        }
    });

    test('the last step done takes the page with it, also when that took its control away', async () => {
        const page = await openPage(STORY, { seen: ALL_BUT_READING });

        await press('Show Me Around');
        await press('Next');
        expect(bubbleTitle()).toBe('More You Can Do');

        await use('article-actions');
        await page.draw({ isLoading: true });
        await later(STEP_DONE_MS + 50);

        expect(bubbleTitle()).toBe('That’s the Whole Tour!');
        expect(saved(api)).toEqual(['tour-article']);
    });
});

describe('from page to page', () => {
    async function atTheQuestion(start: FakePage = {}) {
        const page = await openPage('/all', start);

        await press('Show Me Around');
        await press('Next');
        await press('Next');
        await press('Next');

        return page;
    }

    test('after the last step the same bubble asks, and shows what is done', async () => {
        const page = await openPage('/all');

        await press('Show Me Around');
        await press('Next');
        await press('Next');

        const { translate } = bubble()!.style;

        await press('Next');

        expect(text()).toContain('Next: Reading an Article');
        expect(screen.getByRole('img', { name: '1 of 4 pages seen' })).toBeDefined();
        expect(translate).not.toBe('');
        expect(bubble()?.style.translate).toBe(translate);
        expect(document.activeElement === bubble()).toBe(true);
        expect(saved(api)).toEqual(['tour-front-page']);
        expect(page).toBeDefined();
    });

    test('Show Me opens the next page, the first story first, and the tour goes on there to its goodbye', async () => {
        const page = await atTheQuestion();

        await press('Show Me');
        expect(opened).toEqual([STORY]);
        expect(bubble()).toBeNull();

        await page.at(STORY);
        expect(text()).toContain('Make It Comfortable');
        expect(text()).toContain('1 of 2');

        await press('Next');
        await press('Next');
        expect(text()).toContain('Next: Discover');
        expect(screen.getByRole('img', { name: '2 of 4 pages seen' })).toBeDefined();

        await press('Show Me');
        expect(navigations).toEqual(['/discover']);
        expect(bubble()).toBeNull();

        await page.at('/discover');
        expect(text()).toContain('Found Something Good?');
        // Its only step has no number.
        expect(text()).not.toContain('1 of 1');
        expect(within(bubble()!).getAllByRole('button').map((button) => button.textContent)).toEqual(['End Tour', 'Next']);

        await press('Next');
        expect(text()).toContain('Last Stop: Subscriptions');
        expect(screen.getByRole('img', { name: '3 of 4 pages seen' })).toBeDefined();

        await press('Show Me');

        await page.at('/settings/subscriptions');
        expect(text()).toContain('Change Several at Once');

        await press('Next');
        await press('Next');
        await press('Finish');
        expect(text()).toContain('That’s the Whole Tour!');
        expect(text()).toContain('Enjoy your front page.');
        expect(screen.getByRole('img', { name: '4 of 4 pages seen' })).toBeDefined();
        expect(saved(api)).toEqual(['tour-front-page', 'tour-article', 'tip-discover', 'tour-subscriptions']);

        await press('Go to My Front Page');
        expect(navigations).toEqual(['/discover', '/settings/subscriptions', '/all']);
        expect(bubble()).toBeNull();
    });

    test('Subscriptions is not asked about with one feed: there is nothing to change several of', async () => {
        await openPage('/all', { feeds: 1, hasStories: false, seen: ['tip-discover'] });
        await press('Show Me Around');
        await press('Next');
        await press('Next');

        expect(text()).toContain('That’s the Whole Tour!');
    });

    test('That’s Enough says where the tour is, until Close', async () => {
        await atTheQuestion();
        await press('That’s Enough');

        expect(text()).toContain('No Problem!');
        expect(text()).toContain('the tour is in your account menu.');

        await press('Close');
        expect(bubble()).toBeNull();
        expect(document.activeElement?.textContent).toBe('Front Page');
        expect(saved(api)).toEqual(['tour-front-page']);
    });

    test('or that leaves by itself', async () => {
        await atTheQuestion();
        jest.useFakeTimers();

        try {
            act(() => screen.getByRole('button', { name: 'That’s Enough' }).click());
            act(() => void jest.advanceTimersByTime(STOPPED_MS - 1));
            expect(bubbleTitle()).toBe('No Problem!');

            act(() => void jest.advanceTimersByTime(1));
            expect(bubble()).toBeNull();
        } finally {
            jest.useRealTimers();
        }
    });

    describe('the search of the last step leads to another page', () => {
        async function atTheSearch(start: FakePage = {}) {
            const page = await openPage('/all', start);

            await press(start.children ? 'Take the Tour' : 'Show Me Around');
            await press('Next');
            await press('Next');
            expect(bubbleTitle()).toBe('Jump Anywhere');

            return page;
        }

        test.each([
            ['a page’s own tour', {}],
            ['Take the Tour', { seen: ['tour-front-page', 'tour-article'] as Hint[], children: <TakeTheTour /> }],
        ])('the question comes there, and Show Me opens the front page’s first story: %s', async (_which, start) => {
            const page = await atTheSearch(start);

            await use('palette');
            await page.at('/feed/css-tricks');

            expect(text()).toContain('Next: Reading an Article');
            expect(screen.getByRole('img', { name: '1 of 4 pages seen' })).toBeDefined();

            await press('Show Me');
            expect(navigations).toEqual([STORY]);

            await page.at(STORY);
            expect(text()).toContain('Make It Comfortable');
        });

        test('on an article itself, Show Me starts right there', async () => {
            const page = await atTheSearch();

            await use('palette');
            await page.at(STORY);
            expect(text()).toContain('Next: Reading an Article');

            await press('Show Me');
            expect(text()).toContain('Make It Comfortable');
            expect([...navigations, ...opened]).toEqual([]);
        });

        test('with no story to open it says goodbye there', async () => {
            const page = await openPage('/all', { hasStories: false, seen: ALL_BUT_READING });

            await press('Show Me Around');
            await press('Next');
            await use('palette');
            await page.at('/feed/css-tricks');

            expect(text()).toContain('That’s the Whole Tour!');
        });

        test('going on to yet another page ends it', async () => {
            const page = await atTheSearch();

            await use('palette');
            await page.at('/feed/css-tricks');
            await page.at('/settings');
            expect(bubble()).toBeNull();
        });
    });

    test('a page whose tour was seen before is not asked about', async () => {
        await openPage('/all', { seen: ['tour-article', ...ALL_BUT_READING] });
        await press('Show Me Around');
        await press('Next');
        await press('Next');
        await press('Next');

        expect(text()).toContain('That’s the Whole Tour!');
        // Already there.
        expect(screen.queryByRole('button', { name: 'Go to My Front Page' })).toBeNull();
    });

    test('with no story to open the article is not asked about either', async () => {
        await openPage('/all', { hasStories: false, seen: ALL_BUT_READING });
        await press('Show Me Around');
        await press('Next');
        await press('Next');

        expect(text()).toContain('That’s the Whole Tour!');
        expect(screen.getByRole('img', { name: '3 of 3 pages seen' })).toBeDefined();
        expect(saved(api)).toEqual(['tour-front-page']);
    });

    test('an article that didn’t load is passed over, and its tour can still be offered', async () => {
        const page = await atTheQuestion({ seen: ALL_BUT_READING });

        await press('Show Me');
        await page.draw({ isLoading: true, isBroken: true });
        await page.at(STORY);
        expect(bubble()).toBeNull();

        await page.draw({ isLoading: false });
        expect(text()).toContain('That’s the Whole Tour!');
        expect(screen.getByRole('img', { name: '3 of 3 pages seen' })).toBeDefined();
        expect(saved(api)).toEqual(['tour-front-page']);
    });
});

describe('on Discover', () => {
    async function atDiscover(start: FakePage = {}) {
        const page = await openPage('/all', { hasStories: false, ...start });

        await press('Show Me Around');
        await press('Next');
        await press('Next');
        expect(text()).toContain('Next: Discover');
        await press('Show Me');
        await page.at('/discover');

        return page;
    }

    test('following a feed is doing the step: That’s It! stands where the bubble was, and the tour goes on', async () => {
        const nasa = subscription('s-nasa', 'f-nasa', 'NASA', 'design');

        api.answer('POST', '/api/subscriptions/catalogue', { body: { subscriptions: [nasa], newCategoryIds: [], newSubscriptionIds: ['s-nasa'] } });
        api.answer('GET', '/api/categories', { body: CATEGORY_LIST });
        await atDiscover();

        const { translate } = bubble()!.style;

        await act(async () => screen.getByRole('button', { name: /NASA/ }).click());
        await settle();
        expect(bubbleTitle()).toBe('That’s It!');
        expect(translate).not.toBe('');
        expect(bubble()?.style.translate).toBe(translate);
        expect(document.querySelectorAll('.hint-bubble')).toHaveLength(1);

        await later(STEP_DONE_MS + 50);
        expect(text()).toContain('Last Stop: Subscriptions');
        expect(saved(api)).toEqual(['tour-front-page', 'tip-discover']);
    });

    test('a follow that fails isn’t: the bubble stays where it is, and points at Follow again', async () => {
        api.answer('POST', '/api/subscriptions/catalogue', { status: 500, body: { error: { code: 'internal', message: '', retryable: true } }, held: true });
        api.answer('GET', '/api/subscriptions', { body: SUBSCRIPTION_LIST });
        api.answer('GET', '/api/categories', { body: CATEGORY_LIST });
        await atDiscover();
        await act(async () => screen.getByRole('button', { name: /NASA/ }).click());
        await settle();
        expect(bubbleTitle()).toBe('Found Something Good?');
        expect(document.querySelector('.hint-ring')).toBeNull();

        await act(async () => api.release());
        await settle();
        expect(bubbleTitle()).toBe('Found Something Good?');
        expect(document.querySelector('.hint-ring')).not.toBeNull();
        expect(saved(api)).toEqual(['tour-front-page']);
    });

    test('with no feed left to follow it is passed over', async () => {
        await atDiscover({ hasFollows: false });

        expect(text()).toContain('Last Stop: Subscriptions');
        expect(saved(api)).toEqual(['tour-front-page']);
    });
});

describe('Take the Tour', () => {
    const SEEN_IT_ALL = { seen: ['tour-front-page', 'tour-article'] as const };

    test('from any page it starts once the front page is there, seen or not, and asks about every page', async () => {
        const page = await openPage('/settings', { seen: [...SEEN_IT_ALL.seen], children: <TakeTheTour /> });

        await press('Take the Tour');
        expect(bubble()).toBeNull();

        await page.at('/all');
        expect(text()).toContain('This Dot Means New');

        await press('Next');
        await press('Next');
        await press('Next');
        expect(text()).toContain('Next: Reading an Article');
        expect(screen.getByRole('img', { name: '1 of 4 pages seen' })).toBeDefined();
    });

    test('with no feeds it shows what there is', async () => {
        await openPage('/all', { feeds: 0, hasStories: false, isPhone: true, children: <TakeTheTour /> });
        await press('Take the Tour');

        expect(text()).toContain('Find Your Categories');
        expect(text()).toContain('1 of 2');
    });

    test('a page passed over isn’t in the row of pages, although its tour was seen before', async () => {
        await openPage('/all', { seen: [...SEEN_IT_ALL.seen], hasStories: false, children: <TakeTheTour /> });
        await press('Take the Tour');
        await press('Next');
        await press('Next');

        expect(text()).toContain('Next: Discover');
        expect(screen.getByRole('img', { name: '1 of 3 pages seen' })).toBeDefined();
    });

    test('starts over when a tour is already showing', async () => {
        await openPage('/all', { children: <TakeTheTour /> });
        await press('Show Me Around');
        await press('Next');
        await press('Take the Tour');

        expect(text()).toContain('This Dot Means New');
    });
});

describe('stopping', () => {
    test('End Tour ends it for good, with the focus on the title', async () => {
        await openPage('/all');
        await press('Show Me Around');
        await press('End Tour');

        expect(bubble()).toBeNull();
        expect(saved(api)).toEqual(['tour-front-page']);
        expect(document.activeElement?.textContent).toBe('Front Page');
    });

    test('Escape does too, and leaves the focus where the reader has it', async () => {
        await openPage('/all');
        await press('Show Me Around');
        await act(async () => screen.getByRole('button', { name: 'Search' }).focus());
        await act(async () => void fireEvent.keyDown(document.activeElement!, { key: 'Escape' }));

        expect(bubble()).toBeNull();
        expect(saved(api)).toEqual(['tour-front-page']);
        expect(document.activeElement?.textContent).toBe('Search');
    });

    test('Escape does nothing while the tour is still on its way to a page', async () => {
        const page = await openPage('/settings', { children: <TakeTheTour /> });

        await press('Take the Tour');
        fireEvent.keyDown(document.body, { key: 'Escape' });
        await page.at('/all');

        expect(text()).toContain('This Dot Means New');
    });

    test('leaving at the question ends it', async () => {
        const page = await openPage('/all', { hasStories: true });

        await press('Show Me Around');
        await press('Next');
        await press('Next');
        await press('Next');
        await page.at('/settings');
        await settle();

        expect(bubble()).toBeNull();
    });
});
