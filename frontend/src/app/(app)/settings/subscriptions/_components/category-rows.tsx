'use client';

// A category as All's heading (its tape, how many feeds and any that need attention, closed by an ink rule) and as the
// Categories view's row (two of its feeds' icons, its tape, "2 feeds" leading to them, and their names).

import type { Subscription } from '@frontpage/shared';
import type { Route } from 'next';
import type { MouseEvent } from 'react';
import Link from 'next/link';
import { FeedTile, feedInitial } from '@/components/ui/feed-tile';
import { MarkedText } from '@/components/app-shell/search/marked-text';
import { SelectCheckbox } from '@/components/ui/select-checkbox';
import { UNCATEGORIZED_NAME, type ReaderCategory } from '@/features/categories/reader-categories';
import type { ResolvedLayout } from '../../../_lib/resolve-layout';
import { plural } from '../../_lib/plural';
import { categoryKey } from '../_lib/focus-library-row';
import { categorySearchNote } from '../_lib/manager-view';
import { useSettings, useSettingsActions } from '../_lib/settings-store';
import type { FeedAttention } from '../../../_lib/feed-status';
import { AttentionLink, AttentionNote } from '../../_components/attention-link';
import { CategoryTape } from './category-tape';
import { LibraryRow, RowLayout, UnreadCount } from './library-row';
import { PinMark, SELECTED_ROW, type RowKit } from './row-kit';

interface CategoryHeadingProps {
    // null is Uncategorized, which can't be picked, renamed or deleted.
    category: ReaderCategory | null;
    feedCount: number;
    attention: FeedAttention;
    unread: number;
    layout: ResolvedLayout;
    // The heading's feeds shown under it, which its box picks, and how many of them are picked.
    feedKeys: string[];
    pickedCount: number;
    // The list's search, marked in the name.
    search: string;
    kit: RowKit;
}

interface CategoryRowProps {
    category: ReaderCategory;
    feeds: Subscription[];
    attention: FeedAttention;
    layout: ResolvedLayout;
    isSelected: boolean;
    // The list's search: marked in the name and feed names, and said why when only a feed it holds matches.
    search: string;
    kit: RowKit;
    feedsHref: (categoryId: string) => Route;
}

export function CategoryHeading({ category, feedCount, attention, unread, layout, feedKeys, pickedCount, search, kit }: CategoryHeadingProps) {
    const key = category ? categoryKey(category.id) : 'uncategorized';
    const isSelecting = useSettings((state) => state.isSelecting);
    const { toggleShown } = useSettingsActions();
    const canPick = isSelecting && feedKeys.length > 0;
    const isAllPicked = feedKeys.length > 0 && pickedCount === feedKeys.length;
    const pick = () => toggleShown(feedKeys);

    // In select mode a tap on the heading (not one of its controls) picks its feeds, as a tap on a row picks the row.
    function onTap(event: MouseEvent<HTMLElement>) {
        if (!(event.target instanceof Element) || !event.target.closest('a, button, select, input, label, textarea'))
            pick();
    }

    return (
        <div
            data-row-key={key}
            onClick={canPick ? onTap : undefined}
            className={`lib-heading ${isAllPicked ? SELECTED_ROW : ''} ${canPick ? 'cursor-pointer' : ''}`}
        >
            <span className="lib-text">
                {/* The box leads the tape's line, where the rows' boxes are, so a long name wraps beside it, not under it. */}
                <span className="lib-pick">
                    {/* A heading with no feeds shown has nothing to pick: only the box's room, so every tape starts at the same place. */}
                    <span className="lib-box">
                        {feedKeys.length > 0 ? (
                            <SelectCheckbox label={`Select all feeds in ${category?.name ?? UNCATEGORIZED_NAME}`} checked={isAllPicked} mixed={pickedCount > 0 && !isAllPicked} onChange={pick} />
                        ) : (
                            <span className="size-5" />
                        )}
                    </span>
                    {(category && kit.renameForm(key)) ?? (
                        <h2 className="flex min-w-0 items-center">
                            <CategoryTape
                                name={category?.name ?? UNCATEGORIZED_NAME}
                                color={category?.color ?? null}
                                isUncategorized={!category}
                                search={search}
                            />
                            {category?.pinPosition != null && <PinMark />}
                        </h2>
                    )}
                </span>
                <span className="lib-quiet">
                    <span>{plural(feedCount, 'feed', 'feeds')}</span>
                    {attention.count > 0 && <Attention attention={attention} categoryId={category?.id ?? null} />}
                </span>
            </span>
            <UnreadCount count={unread} />
            <RowLayout layout={layout} />
            <span className="lib-menu">{kit.categoryMenu(category, layout)}</span>
        </div>
    );
}

export function CategoryRow({ category, feeds, attention, layout, isSelected, search, kit, feedsHref }: CategoryRowProps) {
    const key = categoryKey(category.id);
    const note = categorySearchNote(category, feeds, search);
    const isSelecting = useSettings((state) => state.isSelecting);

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
                        <CategoryTape name={category.name} color={category.color} search={search} />
                        {category.pinPosition !== null && <PinMark />}
                        {note && <span className="lib-why">{note}</span>}
                    </span>
                    <span className="lib-quiet">
                        <span className="lib-where">
                            {feeds.length === 0 || isSelecting ? (
                                plural(feeds.length, 'feed', 'feeds')
                            ) : (
                                <Link href={feedsHref(category.id)} onClick={(event) => event.stopPropagation()} className="font-semibold text-ink-2 underline decoration-1 underline-offset-4 hover:decoration-2">
                                    {plural(feeds.length, 'feed', 'feeds')}
                                    <span className="sr-only"> in {category.name}</span>
                                </Link>
                            )}
                        </span>
                        {attention.count > 0 ? (
                            <Attention attention={attention} categoryId={category.id} />
                        ) : (
                            feeds.length > 0 && (
                                <span className="lib-status">
                                    <MarkedText text={namesOf(feeds)} query={search} />
                                </span>
                            )
                        )}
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

// While selecting, a row's links are words: a tap anywhere on it picks it rather than leaving the view.
function Attention({ attention, categoryId }: { attention: FeedAttention; categoryId: string | null }) {
    const isSelecting = useSettings((state) => state.isSelecting);

    return <span className="lib-status lib-problem">{isSelecting ? <AttentionNote attention={attention} /> : <AttentionLink attention={attention} categoryId={categoryId} />}</span>;
}
