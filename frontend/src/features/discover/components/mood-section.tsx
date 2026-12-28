// A mood on Discover: its sticker and name, the line that opens it, then its categories.

import type { DiscoverCategory, DiscoverFeed } from '@frontpage/shared';
import type { MOODS, MoodId } from '@frontpage/shared/catalogue';
import type { ReactNode } from 'react';
import { CategoryIcon, MoodIcon } from '@/components/ui/catalogue-icons';
import { CategoryPanel, type PanelShape } from './category-panel';
import { FeedCard, FeedLine } from './feed-card';
import { LeadStory } from './lead-story';

type Mood = (typeof MOODS)[number];

interface MoodSectionProps {
    mood: Mood;
    // Its categories that have a feed.
    categories: DiscoverCategory[];
    now: Date;
    // The page's first: its photos are in the first screen.
    isFirst?: boolean;
    // A feed's Follow button.
    follow?: (feed: DiscoverFeed) => ReactNode;
    // Where a feed went once followed.
    filed?: (feed: DiscoverFeed, category: DiscoverCategory) => ReactNode;
}

interface PanelProps extends Omit<MoodSectionProps, 'mood' | 'categories'> {
    category: DiscoverCategory;
    color: string;
    shape: PanelShape;
}

// The moods whose cover has its note on the left, so the sides alternate down the page.
const FLIPPED_MOODS = new Set<MoodId>(['teach-me', 'have-fun']);

// The smaller feeds that show before a category is opened.
const FIRST_SMALL = 2;

// The news categories show words alone.
const WITHOUT_PHOTOS = new Set(['world-news', 'business', 'finance']);

const OPENING_LINES: Record<MoodId, string> = {
    'feed-me': 'Dinner ideas, and what dinner does to you.',
    'teach-me': 'End the day a little smarter.',
    'pretty-things': 'Nice to look at, no homework.',
    'have-fun': 'Games, goals and gossip.',
    'catch-me-up': 'What happened while you were busy.',
    'get-nerdy': 'Code, robots and shiny gadgets.',
};

export function MoodSection({ mood, categories, isFirst = false, ...rest }: MoodSectionProps) {
    const color = fieldOf(mood);

    return (
        <section className="discover-mood">
            <MoodOpener mood={mood} />
            <div className="discover-categories" data-halves={categories.length > 2 || undefined}>
                {categories.map((category, index) => (
                    <Panel
                        key={category.id}
                        category={category}
                        color={color}
                        shape={shapeAt(index, categories.length)}
                        isFirst={isFirst && index === 0}
                        {...rest}
                    />
                ))}
            </div>
        </section>
    );
}

export function MoodOpener({ mood }: { mood: Mood }) {
    return (
        <div className="discover-opener">
            <h2 className="discover-mood-name">
                <span aria-hidden="true" className="discover-mood-sticker" style={{ background: fieldOf(mood) }}>
                    <MoodIcon mood={mood.id} />
                </span>
                {mood.name}
            </h2>
            <p className="text-ui text-ink-2">{OPENING_LINES[mood.id]}</p>
        </div>
    );
}

function fieldOf(mood: Mood): string {
    return `var(--color-field-${mood.color})`;
}

// The first has the whole page, as does the second of two; two after it share the page.
function shapeAt(index: number, count: number): PanelShape {
    if (index === 0)
        return 'cover';

    return count === 2 ? 'wide' : 'half';
}

function Panel({ category, color, shape, now, isFirst = false, follow, filed }: PanelProps) {
    const lead = category.feeds.find((feed) => feed.featured) ?? category.feeds[0];
    const others = category.feeds.filter((feed) => feed !== lead);
    const card = { color, now, hasPhotos: !WITHOUT_PHOTOS.has(category.id) };

    const partsOf = (feed: DiscoverFeed) => ({ feed, follow: follow?.(feed), filed: filed?.(feed, category) });

    function small(feed: DiscoverFeed, isFirstScreen = false) {
        const isLastOdd = others.length % 2 === 1 && feed === others.at(-1);

        if (shape === 'half')
            return <FeedLine key={feed.id} {...partsOf(feed)} isLastOdd={isLastOdd} />;

        return <FeedCard key={feed.id} {...partsOf(feed)} {...card} isFirstScreen={isFirstScreen} isLastOdd={isLastOdd} />;
    }

    if (!lead)
        return null;

    return (
        <CategoryPanel
            id={category.id}
            name={category.name}
            color={color}
            feedCount={category.feeds.length}
            shape={shape}
            isFlipped={FLIPPED_MOODS.has(category.mood)}
            sticker={
                <span aria-hidden="true" className="discover-sticker">
                    <CategoryIcon id={category.id} mood={category.mood} />
                </span>
            }
            more={others.length > FIRST_SMALL && others.slice(FIRST_SMALL).map((feed) => small(feed))}
        >
            <LeadStory {...partsOf(lead)} {...card} isFirstScreen={isFirst} showsNewest={shape !== 'half'} />
            {others.slice(0, FIRST_SMALL).map((feed) => small(feed, isFirst))}
        </CategoryPanel>
    );
}
