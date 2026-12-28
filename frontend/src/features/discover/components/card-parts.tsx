// What every card on Discover is made of: the feed's name, its story as a link, and the foot with its time and Follow. Follow
// is never inside a story's link.

import type { DiscoverFeed, DiscoverStory } from '@frontpage/shared';
import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';
import { FeedIcon } from '@/components/ui/feed-icon';
import { feedInitial } from '@/components/ui/feed-tile';
import { Icon } from '@/components/ui/icon';
import { ItemPicture } from '@/components/ui/item-picture';
import { discoverArticleHref } from '@/lib/routes';
import { storySite, storyTime } from '../story';

// What a card needs, large or small.
export interface CardProps {
    feed: DiscoverFeed;
    // Its mood's color, for the pattern in a missing photo's place.
    color: string;
    now: Date;
    // Off in the news categories.
    hasPhotos: boolean;
    // In the first screen: its photo is fetched at once.
    isFirstScreen?: boolean;
    follow?: ReactNode;
    // Where the feed went once followed, in the time's place.
    filed?: ReactNode;
}

interface StoryPhotoProps extends Pick<CardProps, 'feed' | 'color' | 'isFirstScreen'> {
    // How wide it is drawn, as <img sizes>.
    sizes?: string;
}

// The feed's icon, or its letter, square and a little askew.
export function FeedSquare({ feed }: { feed: DiscoverFeed }) {
    const letter = feedInitial(feed.title);

    return (
        <span aria-hidden="true" className="discover-square">
            {feed.iconUrl ? <FeedIcon src={feed.iconUrl} letter={letter} loading="lazy" /> : letter}
        </span>
    );
}

export function FeedName({ feed }: { feed: DiscoverFeed }) {
    return (
        <div className="discover-feed">
            <FeedSquare feed={feed} />
            <h4 title={feed.title}>{feed.title}</h4>
        </div>
    );
}

export function StoryLink({ feed, story, ...props }: Omit<ComponentProps<'a'>, 'href'> & { feed: DiscoverFeed; story: DiscoverStory }) {
    const site = storySite(story);

    if (site)
        return <a href={site.href} target="_blank" rel="noopener noreferrer" {...props} />;

    return <Link href={discoverArticleHref(feed.slug, story.shortId)} {...props} />;
}

export function StoryTitle({ story }: { story: DiscoverStory }) {
    const site = storySite(story);

    return (
        <span dir="auto" className="discover-title">
            {story.title}
            {site && (
                <>
                    <Icon name="open-original" size="inline" className="ms-[0.35em] inline size-[0.8em] align-[-0.05em]" />
                    <span className="sr-only"> (opens {site.host} in a new tab)</span>
                </>
            )}
        </span>
    );
}

// The words of a card: its story, or what the feed writes about when it had none in the last 30 days.
export function StoryText({ feed, children }: { feed: DiscoverFeed; children?: ReactNode }) {
    const story = feed.featured;

    if (!story)
        return <p className="discover-summary text-pretty text-ink-2">{feed.description}</p>;

    return (
        <StoryLink feed={feed} story={story} className="discover-story">
            <StoryTitle story={story} />
            {children}
        </StoryLink>
    );
}

// The story's link again, for the pointer alone: the title beside it is the one that is read out and focused.
export function StoryPhoto({ feed, color, isFirstScreen, sizes }: StoryPhotoProps) {
    const story = feed.featured;
    const picture = (
        <ItemPicture
            src={story?.imageUrl ?? null}
            seed={story?.id ?? feed.id}
            color={color}
            sticker={{ feedId: feed.id, title: feed.title, iconUrl: feed.iconUrl }}
            ratio="3/2"
            stickerSize="card"
            priority={isFirstScreen}
            sizes={sizes}
        />
    );

    if (!story)
        return <div className="discover-photo">{picture}</div>;

    return (
        <StoryLink feed={feed} story={story} tabIndex={-1} aria-hidden="true" className="discover-photo">
            {picture}
        </StoryLink>
    );
}

export function CardFoot({ feed, now, follow, filed }: Pick<CardProps, 'feed' | 'now' | 'follow' | 'filed'>) {
    const sortAt = feed.featured?.sortAt;
    const time = sortAt ? storyTime(sortAt, now) : null;

    return (
        <div className="discover-foot">
            <span className="discover-time">
                <span className="discover-when">
                    {time?.isJustIn && <span className="discover-just-in">Just In</span>}
                    {time && <time dateTime={sortAt}>{time.label}</time>}
                </span>
                {filed}
            </span>
            <FollowPlace>{follow}</FollowPlace>
        </div>
    );
}

// As wide and high as Follow and Following, so the words beside it keep their lines.
export function FollowPlace({ children }: { children: ReactNode }) {
    return <div className="discover-follow">{children}</div>;
}
