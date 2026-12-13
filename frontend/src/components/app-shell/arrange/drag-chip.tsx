'use client';

import { useDndContext } from '@dnd-kit/core';
import { FeedTile } from '@/components/ui/feed-tile';
import { Icon } from '@/components/ui/icon';
import { dataOf, isFeed, zoneOf, type RowData } from './collision';

// What follows the pointer, lifted onto the 4px slab: the row's name, and for a feed, where it would go.
export function DragChip({ dragged }: { dragged: RowData }) {
    const { over } = useDndContext();
    const { row } = dragged;
    const zone = zoneOf(over);
    const isPinning = dragged.group !== 'pinned' && (zone === 'pin' || dataOf(over)?.group === 'pinned');
    const isUnpinning = dragged.group === 'pinned' && zone === 'unpin';
    const filedUnder = isFeed(dragged) && dataOf(over)?.accepts ? dataOf(over)!.row.name : null;
    const target = isPinning ? 'Pinned' : isUnpinning ? 'Unpin' : filedUnder;

    return (
        <div className="drag-chip flex w-max max-w-[min(20rem,calc(100vw-1.5rem))] items-start gap-2.5 rounded-control border-[1.5px] border-ink bg-workspace shadow-lifted px-3 py-2 text-ui leading-6 font-semibold text-ink">
            <span className="flex h-6 flex-none items-center">
                {row.tile ? <FeedTile initial={row.tile} color={row.color} size="sm" iconUrl={row.iconUrl} /> : <span aria-hidden="true" className="field-dot fill-edge size-3 flex-none rounded-full" style={{ background: row.color }} />}
            </span>
            {/* What's carried, then where it would go under it, each with the chip's width: names wrap as in the rows, so
                two that start alike stay apart (two lines hold a category's longest, 50 characters; a feed's long title is
                cut at three). */}
            <span className="flex min-w-0 flex-col">
                <span className="line-clamp-3 [overflow-wrap:break-word]">{row.name}</span>
                {target && (
                    <span className="flex items-start gap-1.5 font-medium text-ink-2">
                        <Icon name={isPinning ? 'pin' : isUnpinning ? 'unpin' : 'next'} size="inline" className="mt-1 flex-none" />
                        <span className="line-clamp-3 [overflow-wrap:break-word]">{target}</span>
                    </span>
                )}
            </span>
        </div>
    );
}
