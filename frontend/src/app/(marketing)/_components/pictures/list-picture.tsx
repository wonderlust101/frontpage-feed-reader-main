// A list page's articles as the reader draws them, from its own row, card and day heading. The first `unread` are unread.

import type { PageLayout } from '@frontpage/shared';
import type { ReactNode } from 'react';
import { FeedSticker } from '@/components/ui/feed-sticker';
import { Icon } from '@/components/ui/icon';
import { ROW_MENU_TRIGGER } from '@/components/ui/row-menu-trigger';
import { ArticleCard } from '@/features/items/components/article-card';
import { ArticleRow } from '@/features/items/components/article-row';
import { FEED_NAME, LINK, NAME } from '@/features/items/components/byline';
import { DateHeading } from '@/features/items/components/date-heading';
import { MediaRow } from '@/features/items/components/media-row';
import { QuietPicture } from '@/features/items/components/quiet-picture';
import { ReadDot } from '@/features/items/components/read-dot';
import { READER_HOME } from '@/lib/routes';
import { SAMPLE_FIELDS, sampleRowTime, toSummary, type SampleArticle } from '../../_data/sample-front-page';
import { Today } from '../today';

interface ArticlesProps {
    articles: readonly SampleArticle[];
    unread: number;
}

interface ListPictureProps extends ArticlesProps {
    // What a row says under its title: All Items names the feed and its category, a category the feed, a feed's page nothing.
    byline: 'feed-and-category' | 'feed' | 'none';
}

interface DayPictureProps {
    // The page's colour, for the heading's stripe.
    field: string;
    unread: number;
    children: ReactNode;
}

export function ListPicture({ articles, unread, byline }: ListPictureProps) {
    return (
        <Articles layout="list">
            {articles.map((article, index) => (
                <ArticleRow key={article.id} {...rowProps(article, index < unread)}>
                    {byline !== 'none' && <FeedName article={article} />}
                    {byline === 'feed-and-category' && <CategoryName article={article} />}
                </ArticleRow>
            ))}
        </Articles>
    );
}

export function MediaPicture({ articles, unread }: ArticlesProps) {
    return (
        <Articles layout="media">
            {articles.map((article, index) => (
                <MediaRow key={article.id} {...rowProps(article, index < unread)} picture={<ArticlePicture article={article} />}>
                    <FeedName article={article} />
                    <CategoryName article={article} />
                </MediaRow>
            ))}
        </Articles>
    );
}

export function CardsPicture({ articles, unread }: ArticlesProps) {
    return (
        <Articles layout="cards">
            {articles.map((article, index) => (
                <ArticleCard
                    key={article.id}
                    {...rowProps(article, index < unread)}
                    variant="picture"
                    picture={<ArticlePicture article={article} stickerSize="card" />}
                    // On a card the dot stands under the middle of the feed's sticker (card-list-item.tsx).
                    category={<CategoryName article={article} className="[&>.field-dot]:mx-[calc(0.75em-0.3125rem)]" />}
                >
                    <FeedName article={article} />
                </ArticleCard>
            ))}
        </Articles>
    );
}

// The day heading over a list, and the list.
export function DayPicture({ field, unread, children }: DayPictureProps) {
    return (
        <section className="day-group">
            <DateHeading group={{ label: 'Today', range: <Today format="short" /> }} stripe={field} unread={unread} spokenCount={`${unread} unread`} />
            {children}
        </section>
    );
}

function Articles({ layout, children }: { layout: PageLayout; children: ReactNode }) {
    return (
        <div data-layout={layout} className="article-list">
            <ul className="day-list @container">{children}</ul>
        </div>
    );
}

function ArticlePicture({ article, stickerSize }: { article: SampleArticle; stickerSize?: 'card' }) {
    return (
        <QuietPicture
            seed={article.id}
            color={SAMPLE_FIELDS[article.category]}
            sticker={{ feedId: article.source, title: article.source, iconUrl: null }}
            ratio="3/2"
            stickerSize={stickerSize}
        />
    );
}

function rowProps(article: SampleArticle, isUnread: boolean) {
    return {
        item: { ...toSummary(article), isRead: !isUnread },
        time: sampleRowTime(article),
        target: { kind: 'reader', href: READER_HOME },
        hasOriginal: true,
        status: <ReadDot isRead={!isUnread} />,
        actions: (
            <button type="button" aria-label={`Actions for ${article.title}`} className={ROW_MENU_TRIGGER}>
                <Icon name="more" />
            </button>
        ),
    } as const;
}

// The reader's byline without its links: a picture has nowhere to go.
function FeedName({ article }: { article: SampleArticle }) {
    return (
        <span className={LINK}>
            <FeedSticker feedId={article.source} title={article.source} size="byline" seed={article.id} />
            <span className={FEED_NAME}>{article.source}</span>
        </span>
    );
}

function CategoryName({ article, className = '' }: { article: SampleArticle; className?: string }) {
    return (
        <span className={`${LINK} ${className}`}>
            <span className="field-dot fill-edge mt-[calc(0.5lh-0.3125rem)] size-2.5 shrink-0 rounded-full" style={{ background: SAMPLE_FIELDS[article.category] }} />
            <span className={NAME}>{article.category}</span>
        </span>
    );
}
