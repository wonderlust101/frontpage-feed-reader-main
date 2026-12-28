// The welcome's made-up Discover answer: the catalogue's moods and categories, with invented feeds and stories, some with an icon or a
// photo and some without. Nothing is fetched.

import type { DiscoverFeed, DiscoverResponse, DiscoverStory } from '@frontpage/shared';
import { MOODS } from '@frontpage/shared/catalogue';
import concert from '../_assets/concert.jpg';
import desk from '../_assets/desk.jpg';
import fog from '../_assets/fog.jpg';
import oranges from '../_assets/oranges.jpg';

type CategoryId = (typeof MOODS)[number]['categories'][number];

interface SampleCategory {
    name: string;
    // The most dependable first.
    feeds: string[];
    // Of its first feed, then of its second.
    stories: [string, string];
    photo?: string;
}

const CATEGORIES: Record<CategoryId, SampleCategory> = {
    'food-cooking': { name: 'Food & Cooking', feeds: ['Salt and Thyme', 'The Slow Oven', 'Weeknight Pan', 'Crumb', 'Pantry Notes'], stories: ['Twelve oranges, one cake', 'What a cold pan does for an egg'], photo: oranges.src },
    'health-wellness': { name: 'Health & Wellness', feeds: ['Steady', 'Good Sleep Weekly', 'The Long Walk', 'Breathing Room'], stories: ['Ten minutes outside before ten', 'Why naps work best before three'] },
    science: { name: 'Science', feeds: ['Orbit Daily', 'Field Notes', 'The Petri Dish', 'Small Particles', 'Deep Time', 'Tidewater Lab'], stories: ['A quiet moon turns out to be ringing', 'The moss that waits forty years for rain'], photo: fog.src },
    culture: { name: 'Culture', feeds: ['The Reading Lamp', 'Open Shelf', 'Second Act', 'Marginalia'], stories: ['The library that lends out its paintings', 'One poem, nine translators'] },
    design: { name: 'Design', feeds: ['Grid and Gutter', 'Paper Cuts', 'The Kerning Room', 'Offset', 'Good Hinges'], stories: ['A chair drawn a hundred times', 'Why road signs changed their a'], photo: desk.src },
    travel: { name: 'Travel', feeds: ['Slow Trains', 'Window Seat', 'The Night Ferry', 'Off Season'], stories: ['Nineteen hours by rail, and worth it', 'Lisbon in the rain'] },
    environment: { name: 'Environment', feeds: ['River Watch', 'Canopy', 'The Hedgerow', 'Low Tide'], stories: ['Beavers are back on the upper river', 'A town plants its own shade'], photo: fog.src },
    gaming: { name: 'Gaming', feeds: ['Extra Life', 'Save Point', 'Coin Slot', 'Second Player', 'Pixel Weather'], stories: ['The puzzle nobody solved for ten years', 'A racing game made by one baker'] },
    sports: { name: 'Sports', feeds: ['Full Time', 'Ninth Inning', 'The Back Straight', 'Sideline'], stories: ['A keeper scores from her own box', 'The hill that decides the race'] },
    entertainment: { name: 'Entertainment', feeds: ['Front Row', 'The Second Screen', 'Encore', 'Cold Open', 'Closing Credits'], stories: ['Three nights, three set lists', 'The scene they shot in one take'], photo: concert.src },
    'world-news': { name: 'World News', feeds: ['The Morning Wire', 'Meridian', 'Harbor Post', 'Late Edition'], stories: ['Two cities agree to share one river', 'Voters go to the polls in the north'] },
    business: { name: 'Business', feeds: ['Open Ledger', 'The Corner Shop', 'Shift Change', 'Trade Winds'], stories: ['A factory goes to four days', 'How a stall became a chain'] },
    finance: { name: 'Finance', feeds: ['Plain Interest', 'Small Change', 'The Rainy Day', 'Compound'], stories: ['What a rate cut means for savers', 'Budgeting with two jars'] },
    programming: { name: 'Programming', feeds: ['Semicolon', 'Green Build', 'CommitMessageMonthly', 'Stack and Heap', 'Every Commit Ever', 'The Null Check'], stories: ['Deleting code is a feature', 'Reading a flame graph in five minutes'], photo: desk.src },
    'artificial-intelligence': { name: 'Artificial Intelligence', feeds: ['Second Guess', 'Weights and Measures', 'The Test Set', 'Gradient'], stories: ['A model that says it is not sure', 'What a small model is good at'] },
    technology: { name: 'Technology', feeds: ['The Hinge', 'Low Battery', 'Port Authority', 'Signal Bars'], stories: ['A laptop you can open with a coin', 'The cable that outlived its phone'] },
};

// Over 100 articles a day, so it starts off, with "Posts a Lot" beside it.
const BUSY_FEED = 'Every Commit Ever';

const ICON_COLORS = ['#04acfb', '#fd9305', '#63de44', '#fe6ab9', '#0bdac9', '#c085fe'];

const ICON_MARKS = ['<circle cx="24" cy="24" r="12"/>', '<path d="M12 36 24 12l12 24z"/>', '<path d="M12 14h24v8H12zM12 28h16v8H12z"/>', '<path d="M24 8 40 24 24 40 8 24z"/>'];

export const SAMPLE_DISCOVER: DiscoverResponse = {
    categories: MOODS.flatMap((mood) =>
        mood.categories.map((id) => {
            const { name, feeds } = CATEGORIES[id];

            return { id, mood: mood.id, name, color: mood.color, feeds: feeds.map((title, index) => sampleFeed(id, title, index)) };
        })),
};

function sampleFeed(categoryId: CategoryId, title: string, index: number): DiscoverFeed {
    const { stories, photo } = CATEGORIES[categoryId];
    const slug = title.toLowerCase().replaceAll(' ', '-');
    const at = Object.keys(CATEGORIES).indexOf(categoryId);

    return {
        id: slug,
        title,
        slug,
        categoryId,
        siteUrl: null,
        // Two in three have an icon; the others show their letter.
        iconUrl: index % 3 === 2 ? null : sampleIcon(at + index),
        description: '',
        isFailing: false,
        isBusy: title === BUSY_FEED,
        featured: null,
        newest: index < 2 ? [sampleStory(`${slug}-story`, stories[index]!, at * 2 + index, index === 0 ? photo : undefined)] : [],
    };
}

function sampleStory(id: string, title: string, hoursAgo: number, photo: string | undefined): DiscoverStory {
    return { id, shortId: id, title, summary: '', imageUrl: photo ?? null, url: null, sortAt: new Date(Date.UTC(2026, 11, 27, 18) - hoursAgo * 3_600_000).toISOString(), isLinkOnly: false };
}

// A plain mark on a field color, drawn in the address itself.
function sampleIcon(seed: number): string {
    const color = ICON_COLORS[seed % ICON_COLORS.length];
    const mark = ICON_MARKS[seed % ICON_MARKS.length];

    return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><rect width="48" height="48" fill="${color}"/><g fill="#0a0a0a">${mark}</g></svg>`)}`;
}
