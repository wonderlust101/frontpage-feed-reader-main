// The note on top of a page: when it is there, what it says, and what each answer does.

import { bubbleTitle, emailNotice, hideTour, note, openPage, press, saved, showTour, use } from '../../../helpers/tour';
import { withDom } from '../../../helpers/dom';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { useTour } from '../../../../src/app/(app)/_hooks/use-tour';
import { verifyDismissedCookie } from '../../../../src/features/auth/verify-dismissed';
import { DEVICE_REDUCES_MOTION } from '../../../../src/lib/preferences/reduced-motion';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { resetMedia, setMedia } from '../../../helpers/media';
import { announced, PREFERENCES, shownToast } from '../../../helpers/reader';

withDom();

let api: ApiStub;

beforeEach(() => {
    showTour();
    api = stubApi();
    api.answer('PATCH', '/api/preferences', ...Array.from({ length: 5 }, () => ({ body: PREFERENCES })));
});

afterEach(() => {
    hideTour();
    resetMedia();
    api.restore();
    document.cookie = 'frontpage-verify-dismissed=; max-age=0; path=/';
});

function TakeTheTour() {
    const { takeTour } = useTour();

    return <button type="button" onClick={takeTour}>Take the Tour</button>;
}

const isShown = () => note() !== null && !note()!.classList.contains('invisible');

describe('the offer', () => {
    test('says what the page has and how many pages there are to see', async () => {
        await openPage('/all');

        expect(isShown()).toBe(true);
        expect(note()?.textContent).toContain('Your front page is ready. A short tour of 4 pages. Stop whenever you like.');
    });

    test.each([
        ['without a story to open', { hasStories: false }, '3 pages'],
        ['with one feed, too few for Subscriptions', { feeds: 1 }, '3 pages'],
        ['for a reader who has seen some of them', { seen: ['tour-article', 'tip-discover'] as const }, '2 pages'],
        ['for a reader who has seen the others', { seen: ['tour-article', 'tip-discover', 'tour-subscriptions'] as const }, 'this page'],
    ])('counts only the pages the tour will go on to: %s', async (_why, page, count) => {
        await openPage('/all', { ...page, seen: 'seen' in page ? [...page.seen] : [] });

        expect(note()?.textContent).toContain(`A short tour of ${count}. Stop whenever you like.`);
    });

    test('counts the article once the stories are there', async () => {
        const page = await openPage('/all', { isLoading: true });

        await page.draw({ isLoading: false });
        expect(note()?.textContent).toContain('4 pages');
    });

    test('on an article it is about reading', async () => {
        await openPage('/all/x7Kp2mQa');

        expect(note()?.textContent).toContain('First article? See how to make reading comfortable in 2 quick steps.');
    });

    test('keeps its place, unseen, while the list loads, so nothing moves when it shows', async () => {
        const page = await openPage('/all', { isLoading: true });

        expect(note()).not.toBeNull();
        expect(isShown()).toBe(false);

        await page.draw({ isLoading: false });
        expect(isShown()).toBe(true);
    });

    test('stays while the article’s controls move to its bar, as the reader scrolls', async () => {
        const page = await openPage('/all/x7Kp2mQa');

        await page.draw({ isBetweenBars: true });
        expect(isShown()).toBe(true);
        expect(note()?.textContent).toContain('in 2 quick steps.');
    });

    test.each([
        ['the reader has seen that tour', '/all', { seen: ['tour-front-page'] as const }],
        ['there is no feed to read yet', '/all', { feeds: 0 }],
        ['the reader has seen the article tour', '/all/x7Kp2mQa', { seen: ['tour-article'] as const }],
    ])('is not made when %s', async (_why, address, page) => {
        await openPage(address, { ...page, seen: 'seen' in page ? [...page.seen] : [] });

        expect(note()).toBeNull();
    });
});

describe('beside “Verify your email”', () => {
    test.each(['No Thanks', 'Show Me Around'])('the front page’s offer goes first; after %s the email notice comes with the next visit, not at once', async (answer) => {
        const page = await openPage('/all', { verifyFor: 'reader-a' });

        expect(isShown()).toBe(true);
        expect(emailNotice()).toBeNull();

        await press(answer);

        if (answer === 'Show Me Around')
            await press('End Tour');

        expect(emailNotice()).toBeNull();

        await page.at('/settings');
        await page.at('/all');
        expect(emailNotice()).not.toBeNull();
        expect(note()).toBeNull();
    });

    test('an article’s offer doesn’t wait for a notice the reader has never seen, but does once it has been up', async () => {
        const page = await openPage('/all', { verifyFor: 'reader-a' });

        await press('No Thanks');
        await page.at('/all/x7Kp2mQa');
        expect(isShown()).toBe(true);

        await page.at('/all');
        expect(emailNotice()).not.toBeNull();
        await page.at('/all/x7Kp2mQa');
        expect(note()).toBeNull();

        document.cookie = verifyDismissedCookie('reader-a');
        await page.draw();
        expect(isShown()).toBe(true);
    });

    test('nor does it come before one who answered the front page’s offer on an earlier visit has closed the notice', async () => {
        await openPage('/all/x7Kp2mQa', { verifyFor: 'reader-a', seen: ['tour-front-page'] });

        expect(note()).toBeNull();
    });

    test('a reader who gets no offer has the notice at once', async () => {
        await openPage('/all', { verifyFor: 'reader-a', feeds: 0 });

        expect(emailNotice()).not.toBeNull();
        expect(note()).toBeNull();
    });

    test('Take the Tour leaves the notice where it is', async () => {
        await openPage('/all', { verifyFor: 'reader-a', seen: ['tour-front-page'], children: <TakeTheTour /> });
        await press('Take the Tour');

        expect(bubbleTitle()).toBe('This Dot Means New');
        expect(emailNotice()).not.toBeNull();
    });

    test('what is left of a tour takes the notice’s place once that is closed', async () => {
        const page = await openPage('/all', { verifyFor: 'reader-a' });

        await press('Show Me Around');
        await page.at('/settings');
        await page.at('/all');
        expect(emailNotice()).not.toBeNull();
        expect(note()).toBeNull();

        await press('Dismiss email reminder');
        expect(note()?.textContent).toContain('Finish the tour?');
        expect(document.querySelector('main')?.firstElementChild === note()).toBe(true);
    });
});

describe('for a screen reader', () => {
    test('the offer is read out once it shows, and not again on a later visit to the page', async () => {
        const page = await openPage('/all', { isLoading: true });

        expect(announced()).toBe('');

        await page.draw({ isLoading: false });
        expect(announced()).toBe('Your front page is ready. A short tour of 4 pages. Stop whenever you like.');

        await page.at('/all/x7Kp2mQa');
        expect(announced()).toBe('First article? See how to make reading comfortable in 2 quick steps.');

        await page.at('/all');
        expect(isShown()).toBe(true);
        expect(announced()).toStartWith('First article?');
    });

    test('nothing is, while the email notice goes first', async () => {
        await openPage('/all', { verifyFor: 'reader-a', seen: ['tour-front-page'] });

        expect(announced()).toBe('');
    });
});

describe('No Thanks', () => {
    test('closes it with one press, for good, and puts the focus on the title', async () => {
        await openPage('/all');
        await press('No Thanks');

        expect(note()).toBeNull();
        expect(saved(api)).toEqual(['tour-front-page']);
        expect(document.activeElement?.textContent).toBe('Front Page');
        expect(bubbleTitle()).toBeNull();
    });

    test.each([
        [false, 'If you change your mind, the tour is in your account menu.'],
        [true, 'If you change your mind, the tour is in the menu at the top left.'],
    ])('a message that leaves by itself says where the tour is (phone: %p)', async (isPhone, message) => {
        await openPage('/all', { isPhone });
        await press('No Thanks');

        expect(shownToast()).toMatchObject({ tone: 'done', lead: 'No Problem', message, windowMs: 6000 });
    });

    test('it stays closed for this visit when the account could not be told', async () => {
        api.restore();
        api = stubApi();
        api.answer('PATCH', '/api/preferences', { status: 500, body: { error: { code: 'internal', message: '', retryable: true } } });

        const page = await openPage('/all');

        await press('No Thanks');
        await page.at('/settings');
        await page.at('/all');

        expect(note()).toBeNull();
    });
});

describe('a tour left halfway', () => {
    test('nothing follows the reader into the article; back on the front page the note offers the rest', async () => {
        const page = await openPage('/all');

        await press('Show Me Around');
        expect(note()).toBeNull();

        await page.at('/all/x7Kp2mQa');
        expect(note()).toBeNull();
        expect(bubbleTitle()).toBeNull();

        await page.at('/all');
        expect(note()?.textContent).toContain('Finish the tour? 2 steps left.');

        await press('Resume Tour');
        expect(note()).toBeNull();
        expect(bubbleTitle()).toBe('Tidy Your Categories');
        expect(saved(api)).toEqual([]);
    });

    test('a step done just before leaving is not asked for again', async () => {
        const page = await openPage('/all');

        await press('Show Me Around');
        await press('Next');
        await use('category-actions');
        expect(bubbleTitle()).toBe('That’s It!');

        await page.at('/settings');
        await page.at('/all');
        expect(note()?.textContent).toContain('Finish the tour? Just one step left.');
    });

    test('End Tour in the note ends it for good', async () => {
        const page = await openPage('/all');

        await press('Show Me Around');
        await page.at('/settings');
        await page.at('/all');
        await press('End Tour');

        expect(note()).toBeNull();
        expect(saved(api)).toEqual(['tour-front-page']);
        expect(document.activeElement?.textContent).toBe('Front Page');
    });
});

describe('what is under it', () => {
    let played: string[];

    beforeEach(() => {
        played = [];
        Object.assign(HTMLElement.prototype, {
            animate(this: HTMLElement, frames: Record<string, unknown>) {
                played.push(`${this.tagName} ${Object.keys(frames).join()}`);

                return { finished: Promise.resolve() };
            },
        });
    });

    afterEach(() => void Reflect.deleteProperty(HTMLElement.prototype, 'animate'));

    test('glides up into its room once the words are gone', async () => {
        setMedia(DEVICE_REDUCES_MOTION, false);
        await openPage('/all');
        await press('No Thanks');

        expect(played).toEqual(['SECTION opacity', 'H1 translate', 'DIV translate']);
        expect(document.querySelectorAll('section')).toHaveLength(0);
    });

    test('is simply there with reduced motion', async () => {
        await openPage('/all');
        await press('No Thanks');

        expect(played).toEqual([]);
    });
});
