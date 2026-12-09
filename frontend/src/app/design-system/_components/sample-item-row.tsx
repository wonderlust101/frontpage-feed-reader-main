// Sample articles drawn as the reader's list draws them: day folders of rows, each byline a feed sticker and the feed name.

import type { ItemSummary } from '@frontpage/shared';
import { FeedSticker } from '@/components/ui/feed-sticker';
import { ArticleRow } from '@/features/items/components/article-row';
import { DayFolder } from '@/features/items/components/day-folder';
import type { DayGroup } from '@/features/items/day-groups';
import { readerArticleHref } from '@/lib/routes';
import { isWebUrl } from '@/lib/web-url';
import type { SampleItem } from '../_data/sample-data';

const FOLDERS: Omit<DayGroup, 'items'>[] = [
    { key: 'today', kind: 'today', label: 'Today', range: 'Friday, Dec 4' },
    { key: 'yesterday', kind: 'yesterday', label: 'Yesterday', range: 'Thursday, Dec 3' },
    { key: 'this-week', kind: 'this-week', label: 'This week', range: 'Nov 30 – Dec 2' },
];

export function SampleFolders({ items, color }: { items: SampleItem[]; color: string }) {
    const groups = FOLDERS.map((folder) => ({ ...folder, samples: items.filter((item) => item.day === folder.key) }))
        .filter((group) => group.samples.length > 0);

    return (
        <div className="flex flex-col gap-7">
            {groups.map(({ samples, ...folder }) => (
                <DayFolder key={folder.key} group={{ ...folder, items: samples.map(toSummary) }} color={color} isToday={folder.kind === 'today'} countLabel={String(samples.length)} spokenCount={`${samples.length} ${samples.length === 1 ? 'article' : 'articles'}`}>
                    {samples.map((item) => (
                        <ArticleRow
                            key={item.id}
                            item={toSummary(item)}
                            time={{ label: item.time, dateTime: item.sortAt, full: item.full }}
                            readerHref={readerArticleHref({ kind: 'all' }, item.id)}
                            originalHref={isWebUrl(item.url) ? item.url : null}
                        >
                            <span className="flex min-w-0 max-w-full items-start gap-2">
                                <FeedSticker feedId={item.source} title={item.source} size="byline" />
                                <span className="min-w-0 break-words text-ink">{item.source}</span>
                            </span>
                        </ArticleRow>
                    ))}
                </DayFolder>
            ))}
        </div>
    );
}

function toSummary(item: SampleItem): ItemSummary {
    return {
        id: item.id,
        feed: { id: item.source, title: item.source, iconUrl: null, categoryId: item.category, health: 'active' },
        title: item.title,
        url: item.url,
        author: null,
        summary: item.summary,
        imageUrl: null,
        publishedAt: item.sortAt,
        sortAt: item.sortAt,
        hasFullContent: false,
        isRead: false,
    };
}
