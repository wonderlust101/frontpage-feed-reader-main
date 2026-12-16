'use client';

// A category as All's heading (its tape, how many feeds and any that need attention, closed by an ink rule) and as the
// Categories view's row (two of its feeds' icons, its tape, "2 feeds" leading to them, and their names).

import type { Subscription } from '@frontpage/shared';
import type { Route } from 'next';
import Link from 'next/link';
import { FeedTile, feedInitial } from '@/components/ui/feed-tile';
import { Icon } from '@/components/ui/icon';
import { SelectCheckbox } from '@/components/ui/select-checkbox';
import { UNCATEGORIZED_NAME, type ReaderCategory } from '@/features/categories/reader-categories';
import type { ResolvedLayout } from '../../../_lib/resolve-layout';
import { plural } from '../../_lib/plural';
import { categoryKey } from '../_lib/focus-library-row';
import { useSettingsActions } from '../_lib/settings-store';
import { useRowTap } from '../_hooks/use-row-tap';
import { CategoryTape } from './category-tape';
import { LibraryRow, RowLayout, UnreadCount } from './library-row';
import { PinMark, SELECTED_ROW, type RowKit } from './row-kit';

interface CategoryHeadingProps {
    // null is Uncategorized, which can't be picked, renamed or deleted.
    category: ReaderCategory | null;
    feedCount: number;
    attention: number;
    unread: number;
    layout: ResolvedLayout;
    isSelected: boolean;
    kit: RowKit;
}

interface CategoryRowProps {
    category: ReaderCategory;
    feeds: Subscription[];
    attention: number;
    layout: ResolvedLayout;
    isSelected: boolean;
    kit: RowKit;
    feedsHref: (categoryId: string) => Route;
}

export function CategoryHeading({ category, feedCount, attention, unread, layout, isSelected, kit }: CategoryHeadingProps) {
    const key = category ? categoryKey(category.id) : 'uncategorized';
    const rowTap = useRowTap();
    const { toggle } = useSettingsActions();
    const onTap = category ? rowTap(key) : undefined;

    return (
        <div data-row-key={key} onClick={onTap} className={`lib-heading ${isSelected ? SELECTED_ROW : ''} ${onTap ? 'cursor-pointer' : ''}`}>
            <span className="lib-text">
                {/* Uncategorized has no box, only its room, so every tape starts at the same place. */}
                <span className="lib-box">
                    {category ? <SelectCheckbox label={`Select ${category.name}`} checked={isSelected} onChange={() => toggle(key)} /> : <span className="size-5" />}
                </span>
                {(category && kit.renameForm(key)) ?? (
                    <h2 className="flex min-w-0 items-center">
                        <CategoryTape name={category?.name ?? UNCATEGORIZED_NAME} color={category?.color ?? null} isUncategorized={!category} />
                        {category?.pinPosition != null && <PinMark />}
                    </h2>
                )}
                <span className="lib-quiet">
                    <span>{plural(feedCount, 'feed', 'feeds')}</span>
                    {attention > 0 && <Attention count={attention} />}
                </span>
            </span>
            <UnreadCount count={unread} />
            <RowLayout layout={layout} />
            <span className="lib-menu">{kit.categoryMenu(category, layout)}</span>
        </div>
    );
}

export function CategoryRow({ category, feeds, attention, layout, isSelected, kit, feedsHref }: CategoryRowProps) {
    const key = categoryKey(category.id);

    return (
        <LibraryRow
            rowKey={key}
            name={category.name}
            isSelected={isSelected}
            lead={
                <span aria-hidden="true" className="lib-stack">
                    {feeds.slice(0, 2).map((feed) => (
                        <span key={feed.id}>
                            <FeedTile initial={feedInitial(feed.title)} color={kit.fieldColor(category.id)} size="sm" iconUrl={feed.iconUrl} loading="lazy" />
                        </span>
                    ))}
                </span>
            }
            unread={category.unread}
            layout={layout}
            menu={kit.categoryMenu(category, layout)}
        >
            {kit.renameForm(key) ?? (
                <>
                    <span className="lib-name">
                        <CategoryTape name={category.name} color={category.color} />
                        {category.pinPosition !== null && <PinMark />}
                    </span>
                    <span className="lib-quiet">
                        <span className="lib-where">
                            {feeds.length === 0 ? (
                                plural(0, 'feed', 'feeds')
                            ) : (
                                <Link href={feedsHref(category.id)} onClick={(event) => event.stopPropagation()} className="font-semibold text-ink-2 underline decoration-1 underline-offset-4 hover:decoration-2">
                                    {plural(feeds.length, 'feed', 'feeds')}
                                    <span className="sr-only"> in {category.name}</span>
                                </Link>
                            )}
                        </span>
                        {attention > 0 ? <Attention count={attention} /> : feeds.length > 0 && <span className="lib-status">{namesOf(feeds)}</span>}
                    </span>
                </>
            )}
        </LibraryRow>
    );
}

// Three names, then how many more, so a category of 150 feeds keeps a short row.
function namesOf(feeds: Subscription[]): string {
    const names = feeds.slice(0, 3).map((feed) => feed.title).join(', ');

    return feeds.length > 3 ? `${names} and ${feeds.length - 3} more` : names;
}

function Attention({ count }: { count: number }) {
    return (
        <span className="lib-status lib-problem">
            <Icon name="info" size="inline" />
            <b>{count === 1 ? '1 needs attention' : `${count} need attention`}</b>
        </span>
    );
}
