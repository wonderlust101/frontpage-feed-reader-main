// A category's lead story: a large photo with its words beside it, or on a paper note over its edge (discover.css). Without a
// photo the app's own pattern takes its place, and without a summary the note only holds less.

import { storySummary } from '../story';
import { CardFoot, FeedName, StoryLink, StoryPhoto, StoryText, type CardProps } from './card-parts';

const NEWEST_SHOWN = 2;

interface LeadStoryProps extends CardProps {
    isFirstScreen?: boolean;
    // The feed's other newest stories, which only a wide page has room for.
    showsNewest: boolean;
}

export function LeadStory({ feed, color, now, hasPhotos, isFirstScreen, showsNewest, follow, filed }: LeadStoryProps) {
    const summary = feed.featured && storySummary(feed.featured);
    const newest = showsNewest ? feed.newest.filter((story) => story.id !== feed.featured?.id).slice(0, NEWEST_SHOWN) : [];

    return (
        <li data-feed={feed.slug} className="discover-lead" data-photo={hasPhotos || undefined}>
            {hasPhotos && <StoryPhoto feed={feed} color={color} isFirstScreen={isFirstScreen} />}
            <div className="discover-note">
                <FeedName feed={feed} />
                <StoryText feed={feed}>
                    {summary && (
                        <span dir="auto" className="discover-summary text-pretty text-ink-2">
                            {summary}
                        </span>
                    )}
                </StoryText>
                {newest.length > 0 && (
                    <div className="discover-newest">
                        <p className="text-meta text-muted">Also New</p>
                        <ul role="list">
                            {newest.map((story) => (
                                <li key={story.id}>
                                    <StoryLink feed={feed} story={story} className="line-clamp-2 text-ui leading-[1.35] font-medium">
                                        {story.title}
                                    </StoryLink>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
                <CardFoot feed={feed} now={now} follow={follow} filed={filed} />
            </div>
        </li>
    );
}
