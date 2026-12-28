// The Discover answer against in-memory Postgres (PGlite): which feeds it has, in what order, and the stories it picks.

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { GUEST_WINDOW_DAYS, type DiscoverStory } from '@frontpage/shared';
import { CATALOGUE } from '@frontpage/shared/catalogue';
import { feeds, items, starterFeeds } from '../../../src/db/schema';
import { createShortId } from '../../../src/lib/short-id';
import { applyCatalogueSync } from '../../../src/modules/guest/guest.catalogue';
import { getDiscover, pickFeatured } from '../../../src/modules/guest/guest.discover';
import { proxiedLink } from '../../../src/modules/images/images.links';
import { SAMPLE_UUID } from '../../helpers/factories';
import { feedIdByUrl, newGuestItem } from '../../helpers/guest-seed';
import { createTestDb } from '../../helpers/test-db';

const NOW = new Date('2026-03-10T12:00:00.000Z');
const PHOTO = 'https://site.example/photo.jpg';
let testDb: Awaited<ReturnType<typeof createTestDb>>;

beforeAll(async () => {
    testDb = await createTestDb();
    await applyCatalogueSync(testDb.db, CATALOGUE);
});

afterAll(async () => {
    await testDb.close();
});

// A category's catalogue feeds by rank. Each test below uses a category of its own.
const ranked = (categoryId: string) => [...CATALOGUE.find((category) => category.id === categoryId)!.feeds].sort((a, b) => a.rank - b.rank);
const idOf = (categoryId: string, rank: number) => feedIdByUrl(testDb.db, ranked(categoryId)[rank - 1]!.feedUrl);
const category = async (categoryId: string) => (await getDiscover(testDb.db, NOW)).categories.find(({ id }) => id === categoryId)!;
const feed = async (feedId: string) => (await getDiscover(testDb.db, NOW)).categories.flatMap((entry) => entry.feeds).find(({ id }) => id === feedId)!;
const setFailures = (feedId: string, consecutiveFailures: number) => testDb.db.update(feeds).set({ consecutiveFailures }).where(eq(feeds.id, feedId));

async function newStory(feedId: string, daysAgo: number, title: string, values: Partial<typeof items.$inferInsert> = {}) {
    const id = await newGuestItem(testDb.db, feedId, NOW, daysAgo, title);

    if (Object.keys(values).length)
        await testDb.db.update(items).set(values).where(eq(items.id, id));
}

describe('pickFeatured', () => {
    const story = (title: string, { summary = '', imageUrl = null }: Partial<DiscoverStory> = {}): DiscoverStory =>
        ({ id: SAMPLE_UUID, shortId: 'x7Kp2mQa', title, summary, imageUrl, url: null, sortAt: NOW.toISOString(), isLinkOnly: false });
    const plain = story('Plain');
    const photo = story('Photo', { imageUrl: PHOTO });
    const summary = story('Summary', { summary: 'A short excerpt.' });
    const both = story('Both', { summary: 'A short excerpt.', imageUrl: PHOTO });

    test('the newest with a photo and a summary comes first', () => {
        expect(pickFeatured([plain, photo, summary, both, { ...both, title: 'Older' }])).toBe(both);
    });

    test('without one, the newest with a summary', () => {
        expect(pickFeatured([plain, photo, summary, { ...summary, title: 'Older' }])).toBe(summary);
    });

    test('without a summary anywhere, the newest', () => {
        expect(pickFeatured([plain, photo])).toBe(plain);
    });

    test('without stories, none', () => {
        expect(pickFeatured([])).toBeNull();
    });
});

describe('getDiscover', () => {
    test('has every category by mood, in the design\'s order', async () => {
        const { categories } = await getDiscover(testDb.db, NOW);

        expect(categories.map(({ mood, id }) => `${mood}: ${id}`)).toEqual([
            'feed-me: food-cooking', 'feed-me: health-wellness',
            'teach-me: science', 'teach-me: culture',
            'pretty-things: design', 'pretty-things: travel', 'pretty-things: environment',
            'have-fun: gaming', 'have-fun: sports', 'have-fun: entertainment',
            'catch-me-up: world-news', 'catch-me-up: business', 'catch-me-up: finance',
            'get-nerdy: programming', 'get-nerdy: artificial-intelligence', 'get-nerdy: technology',
        ]);
    });

    test('a category has the catalogue\'s name and color, and its feeds by rank', async () => {
        const technology = await category('technology');

        expect(technology).toMatchObject({ name: 'Technology', color: 'coral' });
        expect(technology.feeds.map((entry) => entry.title)).toEqual(ranked('technology').map((entry) => entry.title));
        expect(technology.feeds.map((entry) => entry.description)).toEqual(ranked('technology').map((entry) => entry.description));
    });

    test('leaves out a feed after 5 failed checks in a row, not 4, and number 2 then leads', async () => {
        const [first, second] = ranked('design');
        const lead = await idOf('design', 1);
        const leadTitle = async () => (await category('design')).feeds[0]!.title;

        await setFailures(lead, 4);
        expect(await leadTitle()).toBe(first!.title);

        await setFailures(lead, 5);
        expect(await leadTitle()).toBe(second!.title);
        expect((await category('design')).feeds).toHaveLength(ranked('design').length - 1);
    });

    test('a category stays when all its feeds are failing', async () => {
        for (const { feedUrl } of ranked('travel'))
            await setFailures(await feedIdByUrl(testDb.db, feedUrl), 5);

        expect(await category('travel')).toMatchObject({ mood: 'pretty-things', feeds: [] });
    });

    test('a feed whose title the catalogue no longer has comes last', async () => {
        const id = await idOf('culture', 1);

        await testDb.db.update(starterFeeds).set({ title: 'Old title' }).where(eq(starterFeeds.feedId, id));

        expect((await category('culture')).feeds.at(-1)!.title).toBe('Old title');
    });

    test('a feed with nothing in the last 30 days stays, without stories', async () => {
        const id = await idOf('science', 1);

        await newStory(id, GUEST_WINDOW_DAYS + 1, 'Too old');

        expect(await feed(id)).toMatchObject({ featured: null, newest: [], isBusy: false });
    });

    test('features one of the newest 6 and lists the newest 3 without their summary', async () => {
        const id = await idOf('gaming', 1);

        for (let n = 1; n <= 5; n++)
            await newStory(id, n, `Story ${n}`, { summary: '' });

        await newStory(id, 6, 'Story 6', { imageUrl: PHOTO });
        await newStory(id, 7, 'Story 7', { imageUrl: PHOTO });
        expect((await feed(id)).featured).toMatchObject({ title: 'Story 6', summary: 'A short excerpt.', imageUrl: proxiedLink('thumbnail', PHOTO) });

        await newStory(id, 0, 'Story 0');

        const { featured, newest } = await feed(id);

        // Story 6 is the seventh now, so its photo no longer counts.
        expect(featured!.title).toBe('Story 0');
        expect(newest.map(({ title, summary }) => [title, summary])).toEqual([['Story 0', ''], ['Story 1', ''], ['Story 2', '']]);
    });

    test('a picture we can\'t load is no photo', async () => {
        const id = await idOf('sports', 1);

        await newStory(id, 1, 'Broken picture', { imageUrl: 'data:image/gif;base64,R0lGOD' });
        await newStory(id, 2, 'Real picture', { imageUrl: PHOTO });

        const { featured, newest } = await feed(id);

        expect(featured!.title).toBe('Real picture');
        expect(newest[0]!.imageUrl).toBeNull();
    });

    test('a story with nothing to read says so and keeps its url', async () => {
        const id = await idOf('programming', 1);

        await newStory(id, 1, 'Link', { isLinkOnly: true, url: 'https://site.example/link' });

        expect((await feed(id)).featured).toMatchObject({ isLinkOnly: true, url: 'https://site.example/link' });
    });

    test('stories of the same time go by id, highest first, as on the front page', async () => {
        const feedId = await idOf('finance', 1);
        const ids = Array.from({ length: 8 }, () => crypto.randomUUID());

        for (const id of ids)
            await newStory(feedId, 1, id, { id });

        const { featured, newest } = await feed(feedId);
        const expected = [...ids].sort().reverse();

        expect(newest.map(({ title }) => title)).toEqual(expected.slice(0, 3));
        expect(featured!.title).toBe(expected[0]!);
    });

    test('stories of two feeds at the same time each carry their id, which is how the front page orders them', async () => {
        for (const rank of [1, 2]) {
            const feedId = await idOf('environment', rank);
            const id = await newGuestItem(testDb.db, feedId, NOW, 1);
            const { featured, newest } = await feed(feedId);

            expect(featured).toMatchObject({ id, sortAt: '2026-03-09T12:00:00.000Z' });
            expect(newest.map((story) => story.id)).toEqual([id]);
        }
    });

    test('is busy at 701 articles in 7 days, not at 700', async () => {
        const feedId = await idOf('business', 1);
        const at = (daysAgo: number) => new Date(NOW.getTime() - daysAgo * 24 * 60 * 60 * 1000);
        const newItem = (publishedAt: Date) => {
            const guid = crypto.randomUUID();

            return { feedId, guid, shortId: createShortId(), title: guid, summary: '', contentHtml: '', hasFullContent: false, publishedAt, contentHash: 'hash' };
        };

        await testDb.db.insert(items).values([...Array.from({ length: 700 }, () => newItem(at(6.9))), newItem(at(7.1))]);
        expect((await feed(feedId)).isBusy).toBe(false);

        await testDb.db.insert(items).values(newItem(at(1)));
        expect((await feed(feedId)).isBusy).toBe(true);
    });
});
