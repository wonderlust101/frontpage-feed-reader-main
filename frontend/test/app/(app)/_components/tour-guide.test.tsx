// The tour across its pages: doing a step or pressing Next, the questions in between, every way to stop, and what waits.

import { bubble, bubbleTitle, hideTour, opened, openPage, press, saved, settle, showTour, STORY, use } from '../../../helpers/tour';
import { navigations } from '../../../helpers/navigation';
import { withDom } from '../../../helpers/dom';
import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { useTour } from '../../../../src/app/(app)/_hooks/use-tour';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { resetMedia, setMedia } from '../../../helpers/media';
import { PREFERENCES } from '../../../helpers/reader';

withDom();

let api: ApiStub;

const STEP_DONE_MS = 1400;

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
        expect(text()).toContain('This Dot Means New');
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

    test('the last step done takes the page with it, also when that took its control away', async () => {
        const page = await openPage(STORY);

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
    async function atTheQuestion() {
        const page = await openPage('/all');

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

        const { left, top } = bubble()!.style;

        await press('Next');

        expect(text()).toContain('Next: Reading an Article');
        expect(screen.getByRole('img', { name: '1 of 2 pages seen' })).toBeDefined();
        expect([bubble()?.style.left, bubble()?.style.top]).toEqual([left, top]);
        expect(document.activeElement === bubble()).toBe(true);
        expect(saved(api)).toEqual(['tour-front-page']);
        expect(page).toBeDefined();
    });

    test('Show Me opens the first story, and the tour goes on there to its goodbye', async () => {
        const page = await atTheQuestion();

        await press('Show Me');
        expect(opened).toEqual([STORY]);
        expect(bubble()).toBeNull();

        await page.at(STORY);
        expect(text()).toContain('Make It Comfortable');
        expect(text()).toContain('1 of 2');

        await press('Next');
        await press('Next');
        expect(text()).toContain('That’s the Whole Tour!');
        expect(text()).toContain('Enjoy your front page.');
        expect(screen.getByRole('img', { name: '2 of 2 pages seen' })).toBeDefined();
        expect(saved(api)).toEqual(['tour-front-page', 'tour-article']);

        await press('Go to My Front Page');
        expect(navigations).toEqual(['/all']);
        expect(bubble()).toBeNull();
    });

    test('That’s Enough says where the tour is, and that leaves by itself', async () => {
        await atTheQuestion();
        await press('That’s Enough');

        expect(text()).toContain('No Problem!');
        expect(text()).toContain('the tour is in your account menu.');

        await press('Close');
        expect(bubble()).toBeNull();
        expect(document.activeElement?.textContent).toBe('Front Page');
        expect(saved(api)).toEqual(['tour-front-page']);
    });

    test('a page whose tour was seen before is not asked about', async () => {
        await openPage('/all', { seen: ['tour-article'] });
        await press('Show Me Around');
        await press('Next');
        await press('Next');
        await press('Next');

        expect(text()).toContain('That’s the Whole Tour!');
        // Already there.
        expect(screen.queryByRole('button', { name: 'Go to My Front Page' })).toBeNull();
    });

    test('with no story to open the article is not asked about either', async () => {
        await openPage('/all', { hasStories: false });
        await press('Show Me Around');
        await press('Next');
        await press('Next');

        expect(text()).toContain('That’s the Whole Tour!');
        expect(saved(api)).toEqual(['tour-front-page']);
    });

    test('an article that didn’t load is passed over, and its tour can still be offered', async () => {
        const page = await atTheQuestion();

        await press('Show Me');
        await page.draw({ isLoading: true, isBroken: true });
        await page.at(STORY);
        expect(bubble()).toBeNull();

        await page.draw({ isLoading: false });
        expect(text()).toContain('That’s the Whole Tour!');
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
        expect(screen.getByRole('img', { name: '1 of 2 pages seen' })).toBeDefined();
    });

    test('with no feeds it shows what there is', async () => {
        await openPage('/all', { feeds: 0, hasStories: false, isPhone: true, children: <TakeTheTour /> });
        await press('Take the Tour');

        expect(text()).toContain('Find Your Categories');
        expect(text()).toContain('1 of 2');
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
