'use client';

// A list page's frame, whoever reads it: its header with the Unread filter, the page's own notices, then its
// articles. It holds the title's ref, which can't cross from the server page, so Back to top can focus the title.

import type { ItemListResponse } from '@frontpage/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Suspense, useId, useLayoutEffect, useRef, useState, type ComponentType, type ReactNode, type RefObject } from 'react';
import { Capsule } from '@/components/ui/capsule';
import { ArticleListSkeleton } from '@/features/items/components/article-list-skeleton';
import { dayStripe } from '@/features/items/components/date-heading';
import type { ItemScope } from '@/features/items/items-query';
import { renewUnreadLists } from '@/features/items/read-sync';
import { readUnreadOnlyCookie, unreadOnlyCookie } from '@/features/items/unread-only';
import { useListTitle } from '../_hooks/use-list-title';
import { usePageLayout } from '../_hooks/use-page-layout';
import type { FeedStatus } from '../_lib/feed-status';
import { ArticleList } from './article-list';
import { ListHeader, type HeaderMenu, type MarkReadProps, type RenameFieldProps } from './list-header';

// What a list page's route gives it.
export interface ListPageProps {
    scope: ItemScope;
    title: string;
    color: string;
    firstPage: Promise<ItemListResponse | null>;
    // The "Unread" filter the server drew the first page with.
    unreadOnly: boolean;
}

// The page's own part over its list, with what the frame knows.
export interface ListTopProps {
    scope: ItemScope;
    unreadOnly: boolean;
    titleRef: RefObject<HTMLHeadingElement | null>;
}

interface ListFrameProps extends ListPageProps {
    // The page's ⋯ menu, drawn by the page that knows what its visitor may do.
    menu: (menu: HeaderMenu) => ReactNode;
    // The title as a field, when the menu offers Rename (see ListHeader).
    RenameField?: ComponentType<RenameFieldProps>;
    // "Mark N as read", from a page whose list can be missing articles (see ListHeader).
    MarkRead?: ComponentType<MarkReadProps>;
    // A feed's health for the header (see ListHeader), from a page that tracks it.
    status?: FeedStatus | null;
    // Between the header and the articles: the page's own boxes and notes.
    notices?: ReactNode;
    // Over the first day of the list (see ArticleList), anew for each side of the filter.
    ListTop?: ComponentType<ListTopProps>;
    // After the list's end.
    end?: ReactNode;
}

// The brand field: the filter is Frontpage's own, not a category's.
const UNREAD_FIELD = { color: 'var(--color-field-lemon)', onColor: 'var(--color-on-field)' };

const FILTER_NOTE = 'Shows only unread articles. Remembered on this device.';

// The list's first page when the server read it under the other filter: the browser reads it. Marked settled, as React
// marks a promise it has read, so use() takes it at once rather than suspending the list.
const NO_FIRST_PAGE: Promise<null> = Object.assign(Promise.resolve(null), { status: 'fulfilled', value: null });

export function ListFrame(props: ListFrameProps) {
    const { scope, title, color, firstPage, unreadOnly: serverUnreadOnly, menu, RenameField, MarkRead, status, notices, ListTop, end } = props;
    const client = useQueryClient();
    const titleRef = useRef<HTMLHeadingElement>(null);
    // The browser's cookie wins over a page cached before the filter last changed.
    const [unreadOnly, setUnreadOnly] = useState(() => readUnreadOnlyCookie() ?? serverUnreadOnly);
    const filterNoteId = useId();

    // Again each time the list shows: Next keeps it while the reader sets the filter on another.
    useLayoutEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- only a list shown again can find another value
        setUnreadOnly((shown) => readUnreadOnlyCookie() ?? shown);
    }, []);

    // The folders follow a recoloured category, and the empty state a renamed list, as the header does.
    const { title: liveTitle, color: liveColor } = useListTitle(scope, { title, color });
    // From the lists the server seeded, so its HTML is already in the page's layout, skeleton included.
    const { layout } = usePageLayout(scope);

    function toggleUnreadOnly() {
        if (!unreadOnly)
            renewUnreadLists(client);

        document.cookie = unreadOnlyCookie(!unreadOnly);
        setUnreadOnly(!unreadOnly);
    }

    return (
        <>
            <ListHeader
                scope={scope}
                title={title}
                color={color}
                menu={menu}
                RenameField={RenameField}
                MarkRead={MarkRead}
                titleRef={titleRef}
                status={status}
                filtered={unreadOnly}
                filter={
                    // Named apart from the rows' titles, which a screen reader hears as "Unread, <title>"; the note says what it remembers.
                    <>
                        <Capsule
                            field={UNREAD_FIELD}
                            on={unreadOnly}
                            onClick={toggleUnreadOnly}
                            aria-label="Show unread only"
                            aria-describedby={filterNoteId}
                            title={FILTER_NOTE}
                            className="unread-capsule"
                        >
                            Unread
                        </Capsule>
                        <span id={filterNoteId} hidden>
                            {FILTER_NOTE}
                        </span>
                    </>
                }
            />
            {notices}
            <Suspense fallback={<ArticleListSkeleton scope={scope.kind} layout={layout} stripe={dayStripe(scope, liveColor)} />}>
                <ArticleList
                    scope={scope}
                    layout={layout}
                    unreadOnly={unreadOnly}
                    name={liveTitle}
                    color={liveColor}
                    firstPage={unreadOnly === serverUnreadOnly ? firstPage : NO_FIRST_PAGE}
                    titleRef={titleRef}
                    onShowAll={toggleUnreadOnly}
                    top={ListTop && <ListTop key={String(unreadOnly)} scope={scope} unreadOnly={unreadOnly} titleRef={titleRef} />}
                    end={end}
                />
            </Suspense>
        </>
    );
}
