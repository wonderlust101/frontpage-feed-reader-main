'use client';

// A feed's row: its icon, name and quiet line (in Feeds, its category's tag first; then its site and how it is), its
// unread count, layout and ⋯. Redrawn only when what it shows changes; the kit's handlers act on the latest state.

import type { Subscription } from '@frontpage/shared';
import { memo } from 'react';
import { feedInitial } from '@/components/ui/feed-tile';
import { HealthMark } from '@/components/ui/health-mark';
import { MarkedText } from '@/components/app-shell/search/marked-text';
import { agoOf, readerDayOptions } from '@/features/items/day-groups';
import type { FeedDestination } from '@/features/subscriptions/reader-subscriptions';
import { useNow } from '@/lib/hooks/use-now';
import { feedStatus, healthLine } from '../../../_lib/feed-status';
import type { ResolvedLayout } from '../../../_lib/resolve-layout';
import { feedKey } from '../_lib/focus-library-row';
import { feedSearchNote } from '../_lib/manager-view';
import { CategoryTag } from './category-tape';
import { IconTile, LibraryRow } from './library-row';
import { PinMark, type RowKit } from './row-kit';

interface FeedRowProps {
    feed: Subscription;
    unread: number;
    layout: ResolvedLayout;
    isSelected: boolean;
    isArrived: boolean;
    isRenaming: boolean;
    // The letter's fill when the feed has no icon.
    color: string;
    // Feeds' tag for the feed's category; null where the row sits under its category's heading.
    tag: { name: string; color: string | null; isUncategorized?: boolean } | null;
    // Where its ⋯ can move it: the kit's menu reads them, so a new, renamed or deleted category redraws the row.
    destinations: FeedDestination[];
    // The list's search: marked where the row's text matches, and said why where nothing shown does.
    search: string;
    kit: RowKit;
}

export const FeedRow = memo(function FeedRow({ feed, unread, layout, isSelected, isArrived, color, tag, search, kit }: FeedRowProps) {
    const key = feedKey(feed.id);
    const site = siteOf(feed);
    const note = feedSearchNote(feed, search, [feed.title, site, tag?.name ?? '']);

    return (
        <LibraryRow
            rowKey={key}
            name={feed.title}
            isSelected={isSelected}
            isArrived={isArrived}
            lead={<IconTile iconUrl={feed.iconUrl} initial={feedInitial(feed.title)} color={color} />}
            unread={unread}
            layout={layout}
            menu={kit.feedMenu(feed, layout)}
        >
            {kit.renameForm(key) ?? (
                <>
                    <span className="lib-name">
                        <MarkedText text={feed.title} query={search} />
                        {feed.pinPosition !== null && <PinMark />}
                        {note && <span className="lib-why">{note}</span>}
                    </span>
                    <span className="lib-quiet">
                        <span className="lib-where">
                            {tag && <CategoryTag {...tag} search={search} />}
                            {tag && ' '}
                            <MarkedText text={site} query={search} />
                        </span>
                        <FeedHealth feed={feed} />
                    </span>
                </>
            )}
        </LibraryRow>
    );
}, sameRow);

// "Checked 12 min ago", or the problem in the pill's words (why, on hover, in its problem box's) and when the feed last
// worked; a narrow row breaks before "12 min ago", never inside it. Times wait for the page to know the clock, in a line that keeps its height meanwhile.
function FeedHealth({ feed }: { feed: Subscription }) {
    const now = useNow();
    const line = healthLine(feed);

    // Mid-sentence, so "Just now" (a row's own label) reads "just now".
    function ago(iso: string): string {
        const label = now ? agoOf(iso, now, readerDayOptions()) : '';

        return label.charAt(0).toLowerCase() + label.slice(1);
    }

    if (line.kind === 'checked')
        return <span className="lib-status">{line.checkedAt === null ? 'Not checked yet' : now && <>Checked <span className="whitespace-nowrap">{ago(line.checkedAt)}</span></>}</span>;

    const [mark, when, at] = line.kind === 'quiet' ? (['stale', 'checked', line.checkedAt] as const) : ([line.mark, 'last worked', line.lastWorkedAt] as const);

    return (
        <span className="lib-status lib-health" title={feedStatus(feed)?.what}>
            <HealthMark health={mark} label={line.pill} />
            <span className="lib-since">
                <span className="lib-sep">· </span>
                {at === null ? `${when} never` : now && <>{when} <span className="whitespace-nowrap">{ago(at)}</span></>}
            </span>
        </span>
    );
}

// The site's own name: its address without the scheme or "www.", from its home page or else the feed's address.
function siteOf(feed: Subscription): string {
    try {
        return new URL(feed.siteUrl ?? feed.url).hostname.replace(/^www\./, '');
    } catch {
        return '';
    }
}

function sameRow(before: FeedRowProps, after: FeedRowProps): boolean {
    return (
        before.feed === after.feed &&
        before.unread === after.unread &&
        before.layout.layout === after.layout.layout &&
        before.layout.own === after.layout.own &&
        before.layout.parent?.name === after.layout.parent?.name &&
        before.layout.parent?.layout === after.layout.parent?.layout &&
        before.destinations === after.destinations &&
        before.isSelected === after.isSelected &&
        before.isArrived === after.isArrived &&
        before.isRenaming === after.isRenaming &&
        before.color === after.color &&
        before.search === after.search &&
        before.tag?.name === after.tag?.name &&
        before.tag?.color === after.tag?.color
    );
}
