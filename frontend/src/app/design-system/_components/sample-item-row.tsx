// Sample articles drawn as the reader's list draws them: date-headed days of rows, each byline the feed's sticker, name and arrow.

import type { ItemSummary } from '@frontpage/shared';
import { FeedSticker } from '@/components/ui/feed-sticker';
import { Icon } from '@/components/ui/icon';
import { ArticleRow } from '@/features/items/components/article-row';
import { DateHeading } from '@/features/items/components/date-heading';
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
        <div>
            {groups.map(({ samples, ...folder }) => (
                <section key={folder.key} className="day-group">
                    <DateHeading group={folder} stripe={color} unread={samples.length} spokenCount={`${samples.length} ${samples.length === 1 ? 'article' : 'articles'}`} />
                    <ul className="@container">
                        {samples.map((item) => (
                            <ArticleRow
                                key={item.id}
                                item={toSummary(item)}
                                time={{ label: item.time, dateTime: item.sortAt, full: item.full }}
                                readerHref={readerArticleHref({ kind: 'all' }, item.id)}
                                hasOriginal={isWebUrl(item.url)}
                            >
                                {/* The reader's "● Name →" feed link (ArticleByline), drawn still: the demo has no feed pages to open. The
                                    arrow rides on the name's last letter (the demo names are plain ASCII). */}
                                <span className="flex min-w-0 max-w-full items-start gap-2">
                                    <FeedSticker feedId={item.source} title={item.source} size="byline" />
                                    <span className="min-w-0 break-words text-ink underline decoration-ink/35 decoration-[1.5px] underline-offset-[3px]">
                                        {item.source.slice(0, -1)}
                                        <span className="whitespace-nowrap">
                                            {item.source.at(-1)}
                                            <Icon name="forward" size="inline" className="ml-2 inline align-top mt-[calc(0.5lh-0.5rem)]" />
                                        </span>
                                    </span>
                                </span>
                            </ArticleRow>
                        ))}
                    </ul>
                </section>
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
