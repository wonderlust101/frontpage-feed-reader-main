// The welcome's picks: which feeds start on, what turning moods, categories and feeds on and off keeps, which feeds Follow
// sends, and which stories the small front page shows. Drawn from the real catalogue, with made-up stories.

import { describe, expect, test } from 'bun:test';
import { slugify, type CategoryColor, type DiscoverCategory, type DiscoverResponse, type DiscoverStory } from '@frontpage/shared';
import { CATALOGUE, MOODS, type MoodId } from '@frontpage/shared/catalogue';
import { categoryState, feedsOn, followIds, isFeedOn, NO_PICKS, previewStories, toggleCategory, toggleFeed, toggleMood, type Picks } from '../../../src/features/welcome/picks';

interface Today {
    busy?: string[];
    failing?: string[];
    // Feed slug → its newest stories.
    stories?: Record<string, DiscoverStory[]>;
}

// Every catalogue category with its mood, in the order the API gives them.
const CATEGORIES = MOODS.flatMap((mood) => mood.categories.map((id) => ({ ...CATALOGUE.find((category) => category.id === id)!, mood: mood.id })));

// Today's Discover answer as the API gives it: feeds by rank, the failing ones left out.
function discoverToday({ busy = [], failing = [], stories = {} }: Today = {}): DiscoverResponse {
    return {
        categories: CATEGORIES.map(({ id, mood, name, preset, feeds }) => ({
            id,
            mood,
            name,
            color: preset as CategoryColor,
            feeds: feeds
                .toSorted((a, b) => a.rank - b.rank)
                .map((feed) => ({ ...feed, slug: slugify(feed.title, 'feed') }))
                .filter((feed) => !failing.includes(feed.slug))
                .map(({ title, slug, siteUrl, description }) => ({
                    id: `id-of-${slug}`,
                    title,
                    slug,
                    categoryId: id,
                    siteUrl,
                    iconUrl: null,
                    description,
                    isFailing: false,
                    isBusy: busy.includes(slug),
                    featured: null,
                    newest: stories[slug] ?? [],
                })),
        })),
    };
}

function story(id: string, hour: number): DiscoverStory {
    return { id, shortId: id, title: id, summary: '', imageUrl: null, url: null, sortAt: `2026-12-27T${String(hour).padStart(2, '0')}:00:00.000Z`, isLinkOnly: false };
}

const TODAY = discoverToday();

function categoryOf(id: string, discover = TODAY): DiscoverCategory {
    return discover.categories.find((category) => category.id === id)!;
}

const SCIENCE = categoryOf('science');

// Science's feeds, the most dependable first.
const [FIRST, SECOND, THIRD, FOURTH] = SCIENCE.feeds as [DiscoverCategory['feeds'][number], DiscoverCategory['feeds'][number], DiscoverCategory['feeds'][number], DiscoverCategory['feeds'][number]];

function pick(...moods: MoodId[]): Picks {
    return moods.reduce(toggleMood, NO_PICKS);
}

const slugsOn = (picks: Picks, category = SCIENCE) => feedsOn(picks, category).map((feed) => feed.slug);

const ids = (stories: { id: string }[]) => stories.map((shown) => shown.id);

describe('the feeds that start on', () => {
    test('are the three most dependable of every category', () => {
        for (const category of TODAY.categories) {
            const { feeds } = CATALOGUE.find(({ id }) => id === category.id)!;
            const best = [1, 2, 3].map((rank) => slugify(feeds.find((feed) => feed.rank === rank)!.title, 'feed'));

            expect(slugsOn(NO_PICKS, category)).toEqual(best);
        }
    });

    test('never include a busy one: the next in line takes its place', () => {
        const science = categoryOf('science', discoverToday({ busy: [SECOND.slug] }));

        expect(slugsOn(NO_PICKS, science)).toEqual([FIRST.slug, THIRD.slug, FOURTH.slug]);
    });

    test('never include a failing one, which is not in the answer', () => {
        const science = categoryOf('science', discoverToday({ failing: [FIRST.slug] }));

        expect(slugsOn(NO_PICKS, science)).toEqual([SECOND.slug, THIRD.slug, FOURTH.slug]);
    });
});

describe('toggleMood', () => {
    test('keeps the moods in the order they were picked, and takes one out again', () => {
        expect(pick('get-nerdy', 'feed-me').moods).toEqual(['get-nerdy', 'feed-me']);
        expect(pick('get-nerdy', 'feed-me', 'get-nerdy').moods).toEqual(['feed-me']);
    });

    test('a mood taken out and picked again keeps its feeds as they were, as the last pick', () => {
        const changed = toggleCategory(toggleFeed(pick('teach-me', 'feed-me'), SCIENCE, FIRST), categoryOf('culture'));
        const again = toggleMood(toggleMood(changed, 'teach-me'), 'teach-me');

        expect(again).toEqual({ ...changed, moods: ['feed-me', 'teach-me'] });
    });
});

describe('toggleFeed', () => {
    test('turns one feed off and on, and leaves the picks it was given alone', () => {
        const before = pick('teach-me');
        const off = toggleFeed(before, SCIENCE, FIRST);

        expect(isFeedOn(off, SCIENCE, FIRST)).toBe(false);
        expect(slugsOn(off)).toEqual([SECOND.slug, THIRD.slug]);
        expect(toggleFeed(off, SCIENCE, FIRST)).toEqual(before);
        expect(before).toEqual({ moods: ['teach-me'], on: [], out: [], off: [] });
    });

    test('turns on a feed that starts off', () => {
        expect(slugsOn(toggleFeed(NO_PICKS, SCIENCE, FOURTH))).toEqual([FIRST.slug, SECOND.slug, THIRD.slug, FOURTH.slug]);
    });

    test('in a category that is off, turns the category on with only that feed', () => {
        // Before: the first turned off by hand, the fourth on.
        const off = toggleCategory(toggleFeed(toggleFeed(NO_PICKS, SCIENCE, FIRST), SCIENCE, FOURTH), SCIENCE);

        for (const feed of [FIRST, SECOND, FOURTH])
            expect(slugsOn(toggleFeed(off, SCIENCE, feed))).toEqual([feed.slug]);
    });
});

// Feeds start and stop failing or being busy between two visits, which changes the three that start on.
describe('what the reader chose, on a later day', () => {
    const withoutFirst = categoryOf('science', discoverToday({ failing: [FIRST.slug] }));
    const firstIsBusy = categoryOf('science', discoverToday({ busy: [FIRST.slug] }));

    test('a feed turned on stays on when it becomes one of the first three', () => {
        const picks = toggleFeed(NO_PICKS, SCIENCE, FOURTH);

        expect(slugsOn(picks, withoutFirst)).toEqual([SECOND.slug, THIRD.slug, FOURTH.slug]);
        expect(slugsOn(toggleFeed(picks, withoutFirst, FOURTH), withoutFirst)).toEqual([SECOND.slug, THIRD.slug]);
    });

    test('a feed turned off stays off when it is no longer one of the first three', () => {
        const picks = toggleFeed(NO_PICKS, SCIENCE, FIRST);

        expect(slugsOn(picks, firstIsBusy)).toEqual([SECOND.slug, THIRD.slug, FOURTH.slug]);
        expect(slugsOn(toggleFeed(picks, firstIsBusy, FIRST), firstIsBusy)).toEqual([FIRST.slug, SECOND.slug, THIRD.slug, FOURTH.slug]);
    });

    test('the only feed ticked in a category that was off stays the only one', () => {
        const picks = toggleFeed(toggleCategory(NO_PICKS, SCIENCE), SCIENCE, SECOND);

        expect(slugsOn(picks, withoutFirst)).toEqual([SECOND.slug]);
    });

    test('and also when a feed that was failing then works again, one turned on by hand too', () => {
        const withoutFourth = categoryOf('science', discoverToday({ failing: [FIRST.slug, FOURTH.slug] }));
        const off = toggleCategory(toggleFeed(NO_PICKS, SCIENCE, FOURTH), SCIENCE);

        expect(slugsOn(toggleFeed(off, withoutFourth, SECOND))).toEqual([SECOND.slug]);
    });
});

describe('toggleCategory', () => {
    test('off and on again brings back exactly the feeds that were on', () => {
        const picks = toggleFeed(toggleFeed(NO_PICKS, SCIENCE, FIRST), SCIENCE, FOURTH);
        const off = toggleCategory(picks, SCIENCE);

        expect(slugsOn(off)).toEqual([]);
        expect(slugsOn(toggleCategory(off, SCIENCE))).toEqual([SECOND.slug, THIRD.slug, FOURTH.slug]);
    });

    test('with some feeds on, turns the category off', () => {
        expect(categoryState(NO_PICKS, SCIENCE)).toBe('some');
        expect(categoryState(toggleCategory(NO_PICKS, SCIENCE), SCIENCE)).toBe('none');
    });

    test('with every feed on, turns the category off', () => {
        const all = SCIENCE.feeds.slice(3).reduce((picks, feed) => toggleFeed(picks, SCIENCE, feed), NO_PICKS);

        expect(categoryState(all, SCIENCE)).toBe('all');
        expect(categoryState(toggleCategory(all, SCIENCE), SCIENCE)).toBe('none');
    });

    test('brings the starting feeds back when each one was turned off by hand', () => {
        const none = [FIRST, SECOND, THIRD].reduce((picks, feed) => toggleFeed(picks, SCIENCE, feed), NO_PICKS);

        expect(categoryState(none, SCIENCE)).toBe('none');
        expect(slugsOn(toggleCategory(none, SCIENCE))).toEqual([FIRST.slug, SECOND.slug, THIRD.slug]);
    });

    test('and its feeds leave the other categories as they are', () => {
        const culture = categoryOf('culture');
        const picks = toggleFeed(NO_PICKS, culture, culture.feeds[0]!);
        const off = toggleCategory(picks, SCIENCE);
        const oneByOne = [FIRST, SECOND, THIRD].reduce((so, feed) => toggleFeed(so, SCIENCE, feed), picks);

        for (const next of [off, toggleFeed(off, SCIENCE, FOURTH), toggleCategory(oneByOne, SCIENCE)])
            expect(slugsOn(next, culture)).toEqual(slugsOn(picks, culture));
    });
});

describe('followIds', () => {
    test('Feed Me alone gives 6 feeds', () => {
        expect(followIds(pick('feed-me'), TODAY)).toHaveLength(6);
    });

    test('counts every picked mood, whether its sheet was opened or not', () => {
        const all = followIds(pick(...MOODS.map((mood) => mood.id)), TODAY);

        expect(all).toHaveLength(48);
        expect(new Set(all).size).toBe(48);
    });

    test('gives ids in the order of the moods and the ranks, whatever was picked first', () => {
        const picks = toggleCategory(toggleFeed(pick('teach-me', 'feed-me'), SCIENCE, FOURTH), categoryOf('culture'));
        const feedMe = ['food-cooking', 'health-wellness'].flatMap((id) => categoryOf(id).feeds.slice(0, 3));

        expect(followIds(picks, TODAY)).toEqual([...feedMe, FIRST, SECOND, THIRD, FOURTH].map((feed) => feed.id));
    });

    test('is empty with nothing picked, and with every feed off', () => {
        const allOff = ['science', 'culture'].reduce((picks, id) => toggleCategory(picks, categoryOf(id)), pick('teach-me'));

        expect(followIds(NO_PICKS, TODAY)).toEqual([]);
        expect(followIds(allOff, TODAY)).toEqual([]);
    });

    test('leaves out a feed turned on that is failing today', () => {
        const picks = toggleFeed(pick('teach-me'), SCIENCE, FOURTH);

        expect(followIds(picks, discoverToday({ failing: [FOURTH.slug] }))).not.toContain(FOURTH.id);
    });
});

describe('previewStories', () => {
    // Quanta Magazine leads Science, Bon Appétit leads Food & Cooking, The Verge leads Technology.
    const discover = discoverToday({
        stories: {
            'quanta-magazine': [story('science-1', 20), story('science-2', 19), story('science-3', 18)],
            'bon-appetit': [story('food-1', 10), story('food-2', 9)],
            'the-verge': [story('tech-1', 15), story('tech-2', 8)],
        },
    });
    const shown = (picks: Picks, today = discover) => ids(previewStories(picks, today));

    test('leads with the last pick, then the one before it, whichever is newer', () => {
        expect(shown(pick('teach-me', 'feed-me')).slice(0, 2)).toEqual(['food-1', 'science-1']);
        expect(shown(pick('teach-me', 'feed-me', 'get-nerdy'))).toEqual(['tech-1', 'food-1', 'science-1']);
    });

    test('a mood shows its first category that has a story, not a newer one of its others', () => {
        const health = discoverToday({ stories: { 'psychology-today': [story('health-1', 22)], 'bon-appetit': [story('food-1', 10)] } });

        expect(shown(pick('feed-me'), health)).toEqual(['food-1', 'health-1']);
        expect(shown(toggleCategory(pick('feed-me'), categoryOf('food-cooking')), health)).toEqual(['health-1']);
    });

    test('after the picks comes the newest, and no feed has two while another has one', () => {
        const more = discoverToday({
            stories: { 'quanta-magazine': [story('science-1', 20), story('science-2', 19)], 'bon-appetit': [story('food-1', 10)], 'psychology-today': [story('health-1', 7)] },
        });

        expect(shown(pick('teach-me', 'feed-me'), more)).toEqual(['food-1', 'science-1', 'health-1']);
        expect(shown(pick('teach-me', 'feed-me'))).toEqual(['food-1', 'science-1', 'science-2']);
        expect(shown(pick('teach-me'))).toEqual(['science-1', 'science-2', 'science-3']);
    });

    test('splits stories of the same time by id, highest first, as the front page does', () => {
        const [first, second] = SCIENCE.feeds;
        const sameTime = discoverToday({ stories: { [first!.slug]: [story('a', 12)], [second!.slug]: [story('b', 12)] } });

        expect(shown(pick('teach-me'), sameTime)).toEqual(['b', 'a']);
    });

    test('leaves out the stories of a feed or a category that is off', () => {
        const picks = pick('feed-me', 'teach-me');
        const quanta = SCIENCE.feeds.find((feed) => feed.slug === 'quanta-magazine')!;

        expect(shown(toggleFeed(picks, SCIENCE, quanta))).toEqual(['food-1', 'food-2']);
        expect(shown(toggleCategory(picks, SCIENCE))).toEqual(['food-1', 'food-2']);
    });

    test('is empty before the first pick', () => {
        expect(shown(NO_PICKS)).toEqual([]);
    });

    test('the last pick without a story gives its place to the pick before it', () => {
        expect(shown(pick('teach-me', 'feed-me', 'have-fun'))).toEqual(['food-1', 'science-1', 'science-2']);
    });
});
