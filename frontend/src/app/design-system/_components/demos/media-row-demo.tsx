// Media rows and their pictures as the reader draws them: a sample photo, an article with none, and each field's quiet pattern.

import type { ItemSummary } from '@frontpage/shared';
import { PICKABLE_FIELDS } from '@/features/categories/fields';
import { ItemPicture } from '@/components/ui/item-picture';
import { MediaRow } from '@/features/items/components/media-row';
import { ReadDot } from '@/features/items/components/read-dot';
import { readerArticleHref } from '@/lib/routes';
import desk from '../../_assets/desk.jpg';
import { getCategory } from '../../_data/sample-data';
import { SampleByline } from '../sample-item-row';

interface SampleArticle {
    id: string;
    title: string;
    summary: string;
    source: string;
    imageUrl: string | null;
}

const SORT_AT = '2026-12-04T13:15:00Z';
const TIME = { label: '2h ago', dateTime: SORT_AT, full: 'December 4, 2026 at 1:15 PM' };

const ARTICLES: SampleArticle[] = [
    {
        id: 'media-photo',
        title: 'Designing for one-handed reading',
        summary: 'Where thumbs rest, what they reach, and why the bottom of the screen is the new top.',
        source: 'Figma Blog',
        imageUrl: desk.src,
    },
    {
        id: 'media-pattern',
        title: 'Progressive disclosure, revisited',
        summary: 'Show the next step, not every step: a look at menus, settings and forms that open as you go.',
        source: 'Nielsen Norman Group',
        imageUrl: null,
    },
];

export function MediaRowsDemo() {
    const color = getCategory('design').field.color;

    return (
        <ul className="@container rule-t">
            {ARTICLES.map((article) => {
                const item = toSummary(article);
                const sticker = { feedId: article.source, title: article.source, iconUrl: null };

                return (
                    <MediaRow
                        key={article.id}
                        item={item}
                        time={TIME}
                        target={{ kind: 'reader', href: readerArticleHref({ kind: 'all' }, article.id) }}
                        hasOriginal
                        status={<ReadDot isRead={false} />}
                        picture={<ItemPicture src={article.imageUrl} seed={article.id} color={color} sticker={sticker} ratio="3/2" />}
                    >
                        <SampleByline source={article.source} />
                    </MediaRow>
                );
            })}
        </ul>
    );
}

// Every field at the Media row's size, "No color" in ink lines.
export function QuietPatternsDemo() {
    return (
        <ul className="grid grid-cols-[repeat(auto-fill,150px)] gap-x-6 gap-y-5">
            {PICKABLE_FIELDS.map((field) => {
                const sticker = { feedId: field.id, title: field.name, iconUrl: null };

                return (
                    <li key={field.id}>
                        <ItemPicture src={null} seed={`pattern-${field.id}`} color={field.id === 'none' ? null : field.color} sticker={sticker} ratio="3/2" />
                        <p className="mt-2 text-meta text-ink-2">{field.name}</p>
                    </li>
                );
            })}
        </ul>
    );
}

function toSummary(article: SampleArticle): ItemSummary {
    return {
        id: article.id,
        shortId: article.id,
        feed: { id: article.source, title: article.source, slug: article.source, iconUrl: null, categoryId: 'design', health: 'active', language: null },
        title: article.title,
        url: 'https://example.com/',
        author: null,
        summary: article.summary,
        imageUrl: article.imageUrl,
        publishedAt: SORT_AT,
        sortAt: SORT_AT,
        firstSeenAt: SORT_AT,
        hasFullContent: false,
        isLinkOnly: false,
        discussionUrl: null,
        isRead: false,
    };
}
