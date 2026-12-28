// The small front page the picks fill with real stories: beside the moods where there is room, and one line above the buttons
// elsewhere. A preview only: nothing in it opens.

import type { MoodId } from '@frontpage/shared/catalogue';
import { ViewTransition, type CSSProperties, type ReactNode } from 'react';
import { useArrival } from '@/components/feedback/hooks/use-arrival';
import { CategoryIcon } from '@/components/ui/catalogue-icons';
import { tokenEasing } from '@/lib/token-easing';
import { feedCount } from '../feed-count';
import { FRONT_PAGE_TRANSITION, letReaderGoFirst } from '../front-page-opening';
import { useImageFailure } from '../hooks/use-image-failure';
import { followIds, lastPickStory, previewStories, type Picks } from '../picks';
import type { WelcomeDiscover, WelcomeStory } from '../welcome-discover';
import './small-front-page.css';

interface SmallFrontPageProps {
    readerName: string;
    discover: WelcomeDiscover;
    picks: Picks;
    // As the page opened: what is on it then doesn't slide in.
    isUntouched: boolean;
    // The reader comes in at page 1, so the paper is laid down once.
    isFirstLook: boolean;
}

// Three categories on their stickers, pressed on one after the other as the reader comes in.
const WAITING: { category: string; mood: MoodId; style: CSSProperties }[] = [
    { category: 'food-cooking', mood: 'feed-me', style: { '--mood': 'var(--color-field-coral)', '--lean': '3.6deg', '--turn': '-9deg', '--beat': '300ms' } },
    { category: 'science', mood: 'teach-me', style: { '--mood': 'var(--color-field-aqua)', '--lean': '-2.7deg', '--turn': '7deg', '--beat': '390ms' } },
    { category: 'design', mood: 'pretty-things', style: { '--mood': 'var(--color-field-rose)', '--lean': '-2.7deg', '--turn': '-5deg', '--beat': '450ms' } },
];

export function SmallFrontPage({ readerName, discover, picks, isUntouched, isFirstLook }: SmallFrontPageProps) {
    const [lead, ...others] = previewStories(picks, discover);
    const newestPick = lastPickStory(picks, discover);

    return (
        <ViewTransition {...FRONT_PAGE_TRANSITION} onShare={letReaderGoFirst}>
            <aside aria-label="Preview of your front page" data-first-look={isFirstLook || undefined} className="small-front-page">
                <p className="small-front-page-name">{readerName}’s Front Page</p>
                {lead
                    ? <SmallStories lead={lead} others={others} discover={discover} isUntouched={isUntouched} newestPick={newestPick} />
                    : <Waiting isUntouched={isUntouched} />}
                {picks.moods.length > 0 && <p className="small-from">From {feedCount(followIds(picks, discover).length)}</p>}
            </aside>
        </ViewTransition>
    );
}

// The last pick's story, on screens without room for the page itself.
export function LatestStory({ story }: { story: WelcomeStory | null }) {
    if (!story) {
        return (
            <p className="latest-story text-meta text-ink-2">
                <span aria-hidden="true" className="latest-story-spot" />
                Your first story lands here.
            </p>
        );
    }

    return (
        <p className="latest-story text-meta">
            <StoryPhoto key={story.id} src={story.imageUrl} />
            <span className="min-w-0">
                <strong className="block truncate font-semibold">{story.title}</strong>
                <span className="block truncate text-ink-2">On your front page</span>
            </span>
        </p>
    );
}

interface SmallStoriesProps {
    lead: WelcomeStory;
    others: WelcomeStory[];
    discover: WelcomeDiscover;
    isUntouched: boolean;
    newestPick: WelcomeStory | null;
}

function SmallStories({ lead, others, discover, isUntouched, newestPick }: SmallStoriesProps) {
    return (
        <div>
            <Story key={lead.id} isNew={!isUntouched} className="small-lead">
                <StoryPhoto src={lead.imageUrl} />
                <strong>{lead.title}</strong>
                <small>{feedTitle(lead, discover)}</small>
            </Story>
            {others.length > 0 && (
                <ul className="small-stories">
                    {others.map((story) => (
                        <li key={story.id}>
                            <Story isNew={!isUntouched && story === newestPick}>
                                <strong>{story.title}</strong>
                                <small>{feedTitle(story, discover)}</small>
                            </Story>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

function Waiting({ isUntouched }: { isUntouched: boolean }) {
    return (
        <div className="small-waiting" data-untouched={isUntouched || undefined}>
            <span aria-hidden="true" className="flex">
                {WAITING.map(({ category, mood, style }) => (
                    <span key={category} className="mood-sticker" style={style}>
                        <CategoryIcon id={category} mood={mood} />
                    </span>
                ))}
            </span>
            <p className="text-ui text-ink-2">Pick something and your first story will show up here.</p>
        </div>
    );
}

function Story({ isNew, className, children }: { isNew: boolean; className?: string; children: ReactNode }) {
    const ref = useArrival<HTMLDivElement>((story) => {
        if (isNew)
            story.animate({ opacity: [0, 1], translate: ['0 -0.5rem', '0 0'] }, { duration: 240, easing: tokenEasing('out') });
    });

    return (
        <div ref={ref} className={className}>
            {children}
        </div>
    );
}

// Its room is kept while it loads. One that fails leaves, and the title stands alone, as it does for a story without one.
function StoryPhoto({ src }: { src: string | null }) {
    const { hasFailed, ...watch } = useImageFailure();

    if (!src || hasFailed)
        return null;

    // eslint-disable-next-line @next/next/no-img-element -- already a thumbnail from our API
    return <img {...watch} src={src} alt="" className="small-photo" />;
}

function feedTitle(story: WelcomeStory, discover: WelcomeDiscover): string | undefined {
    return discover.categories.flatMap((category) => category.feeds).find((feed) => feed.newest.includes(story))?.title;
}
