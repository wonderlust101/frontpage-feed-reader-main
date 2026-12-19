'use client';

// A list page's frame, whoever reads it: its header with the Unread filter, the offline strip, the page's own notices,
// then its articles. It holds the title's ref, which can't cross from the server page, so Back to top can focus the title.

import type { ItemListResponse } from '@frontpage/shared';
import { useQueryClient } from '@tanstack/react-query';
import { Suspense, useEffect, useId, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { Capsule } from '@/components/ui/capsule';
import { ArticleListSkeleton } from '@/features/items/components/article-list-skeleton';
import { dayStripe } from '@/features/items/components/date-heading';
import type { ItemScope } from '@/features/items/items-query';
import { readUnreadOnlyCookie, unreadOnlyCookie } from '@/features/items/unread-only';
import { useOnline } from '@/lib/hooks/use-online';
import { ITEM_COUNTS_KEY } from '@/lib/query/keys';
import { useListTitle } from '../_hooks/use-list-title';
import { usePageLayout } from '../_hooks/use-page-layout';
import type { FeedStatus } from '../_lib/feed-status';
import { ArticleList } from './article-list';
import { ListHeader, type HeaderMenu, type RenameFieldProps } from './list-header';
import { OfflineStrip } from './offline-strip';

// What a list page's route gives it.
export interface ListPageProps {
    scope: ItemScope;
    title: string;
    color: string;
    firstPage: Promise<ItemListResponse | null>;
    // The "Unread" filter the server drew the first page with.
    unreadOnly: boolean;
}

interface ListFrameProps extends ListPageProps {
    // The page's ⋯ menu, drawn by the page that knows what its visitor may do.
    menu: (menu: HeaderMenu) => ReactNode;
    // The title as a field, when the menu offers Rename (see ListHeader).
    RenameField?: ComponentType<RenameFieldProps>;
    // A feed's health for the header (see ListHeader), from a page that tracks it.
    status?: FeedStatus | null;
    problemBoxShown?: boolean;
    lastBroken?: FeedStatus;
    // Between the header and the articles: the page's own boxes and notes.
    notices?: ReactNode;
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
    const { scope, title, color, firstPage, unreadOnly: serverUnreadOnly, menu, RenameField, status, problemBoxShown, lastBroken, notices, end } = props;
    const client = useQueryClient();
    const online = useOnline();
    const { announce } = useFeedbackActions();
    const titleRef = useRef<HTMLHeadingElement>(null);
    // The browser's cookie wins over a page cached before the filter last changed.
    const [unreadOnly, setUnreadOnly] = useState(() => readUnreadOnlyCookie() ?? serverUnreadOnly);
    const filterNoteId = useId();
    // The folders follow a recoloured category, and the empty state a renamed list, as the header does.
    const { title: liveTitle, color: liveColor } = useListTitle(scope, { title, color });
    // From the lists the server seeded, so its HTML is already in the page's layout, skeleton included.
    const { layout } = usePageLayout(scope);

    // Said as the browser goes offline, never for a page opened offline: the strip arrives already filled, so a live
    // region on it is often not read.
    useEffect(() => {
        const sayOffline = () => announce("You're offline.");

        window.addEventListener('offline', sayOffline);

        return () => window.removeEventListener('offline', sayOffline);
    }, [announce]);

    function toggleUnreadOnly() {
        document.cookie = unreadOnlyCookie(!unreadOnly);
        setUnreadOnly(!unreadOnly);
    }

    // What never loaded (a failed first page) is read again, and the counts, so the header catches up too.
    function tryAgainOffline() {
        void client.refetchQueries({
            type: 'active',
            predicate: (query) => (query.state.status === 'error' && query.state.data === undefined) || query.queryKey[0] === ITEM_COUNTS_KEY[0],
        });
    }

    return (
        <>
            <ListHeader
                scope={scope}
                title={title}
                color={color}
                menu={menu}
                RenameField={RenameField}
                titleRef={titleRef}
                status={status}
                problemBoxShown={problemBoxShown}
                lastBroken={lastBroken}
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
            {!online && <OfflineStrip onTryAgain={tryAgainOffline} />}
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
                    end={end}
                />
            </Suspense>
        </>
    );
}
