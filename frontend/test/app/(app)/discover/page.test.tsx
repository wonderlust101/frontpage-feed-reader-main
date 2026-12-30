// The /discover address: an ended session goes through /signed-out and back, before the catalogue is read; a reader gets
// the six moods; a failed read throws to the app's error card.

import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import type { DiscoverResponse } from '@frontpage/shared';
import { READER_SECTIONS } from '../../../../src/app/(app)/_lib/shell-sections';
import { ShellPathname, ShellProvider } from '../../../../src/components/app-shell/shell-context';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { path } from '../../../helpers/navigation';
import '../../../helpers/popover';
import { ReaderScreen } from '../../../helpers/reader';
import { request } from '../../../helpers/request-headers';
import { renderPage } from '../../../helpers/server-page';

mock.module('server-only', () => ({}));

const realCache = await import('next/cache');

mock.module('next/cache', () => ({ ...realCache, cacheLife: () => {} }));
process.env.API_URL = 'http://api.test';

const { default: DiscoverPage } = await import('../../../../src/app/(app)/discover/page');
const { Moods } = await import('../../../../src/app/(app)/discover/_components/moods');

const USER = { id: 'reader-a', name: 'Ada', email: 'ada@example.com', emailVerified: true };

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
    request.cookie = 'better-auth.session_token=abc';
});

afterEach(() => {
    api.restore();
    request.cookie = '';
    path.name = '/all';
});

// `readers`: the page's parts that ask, the moods and its two lists. On the server they share one answer.
function answerDiscover(body: DiscoverResponse, readers = 1) {
    for (let reader = 0; reader < readers; reader++) {
        api.answer('GET', '/api/auth/get-session', { body: { session: {}, user: USER } });
        api.answer('GET', '/api/guest/discover', { body });
    }
}

// The whole page in a reader's shell.
function renderDiscover() {
    return renderPage(
        <ShellPathname>
            <ShellProvider homeHref="/all" sections={READER_SECTIONS} previews={[]} categories={[]} pinned={[]} nav={null}>
                <ReaderScreen><DiscoverPage /></ReaderScreen>
            </ShellProvider>
        </ShellPathname>,
    );
}

const FEED: DiscoverResponse['categories'][number]['feeds'][number] = { id: 'f1', title: 'NASA', slug: 'nasa', categoryId: 'science', siteUrl: null, iconUrl: null, description: 'Space.', isFailing: false, isBusy: false, featured: null, newest: [] };

const SCIENCE: DiscoverResponse = { categories: [{ id: 'science', mood: 'teach-me', name: 'Science', color: 'aqua', feeds: [FEED] }] };

describe('Discover page', () => {
    test('has one title, which code can focus, and says what to do', async () => {
        answerDiscover(SCIENCE, 3);

        const page = await renderDiscover();
        const titles = page.querySelectorAll('h1');

        expect(titles.length).toBe(1);
        expect(titles[0]?.textContent).toBe('What Are You in the Mood For?');
        expect(titles[0]?.getAttribute('tabindex')).toBe('-1');
        expect(page.textContent).toContain('Pick a category and open any article. If you like the feed, press Follow.');
    });

    test('its content, where Skip to Content leads, starts after the list of categories', async () => {
        answerDiscover(SCIENCE, 3);

        const page = await renderDiscover();
        const content = page.querySelector('#discover-content');

        expect(content?.getAttribute('tabindex')).toBe('-1');
        expect(content?.contains(page.querySelector('h1'))).toBe(true);
        expect(content?.contains(page.querySelector('.discover-stops'))).toBe(false);
    });

    test('has both sections at its top for a phone, whose header has no room for them, with Discover marked', async () => {
        path.name = '/discover';
        answerDiscover(SCIENCE, 3);

        const page = await renderDiscover();
        const tabs = [...page.querySelectorAll('nav[aria-label="Sections"] a')];

        expect(tabs.map((tab) => [tab.getAttribute('href'), tab.getAttribute('aria-current')])).toEqual([['/all', null], ['/discover', 'true']]);
    });

    test('with an ended session, redirects through /signed-out and back without reading the catalogue', async () => {
        api.answer('GET', '/api/auth/get-session', { status: 401 });

        const error = await Moods().catch((caught: { digest: string }) => caught);

        expect((error as { digest: string }).digest).toContain('/signed-out?next=%2Fdiscover');
        expect(api.requests.map((sent) => sent.path)).toEqual(['/api/auth/get-session']);
    });

    test('shows a mood once one of its categories has a feed, in the moods\' order', async () => {
        answerDiscover({
            categories: [
                { id: 'food-cooking', mood: 'feed-me', name: 'Food & Cooking', color: 'coral', feeds: [] },
                { id: 'science', mood: 'teach-me', name: 'Science', color: 'aqua', feeds: [FEED] },
            ],
        });

        const page = await renderPage(<ReaderScreen>{await Moods()}</ReaderScreen>);

        expect([...page.querySelectorAll('.discover-moods h2')].map((heading) => heading.textContent)).toEqual(['Teach Me Something', 'You’ve Reached the End']);
        expect(page.textContent).toContain('End the day a little smarter.');
        expect(page.querySelector('.discover-follow button')?.textContent).toContain('NASA');
    });

    test('without any feed it throws too, as a page of nothing looks broken', async () => {
        answerDiscover({ categories: [] });

        await expect(Moods()).rejects.toThrow('no feeds');
    });

    test('a failed read throws, for the app\'s error card', async () => {
        api.answer('GET', '/api/auth/get-session', { body: { session: {}, user: USER } });
        api.answer('GET', '/api/guest/discover', { status: 500 });

        await expect(Moods()).rejects.toThrow('500');
    });
});
