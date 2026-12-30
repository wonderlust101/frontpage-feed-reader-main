'use client';

// What a list holds, under its title: "12 unread · 240 articles", or "All caught up", which stamps on as the last unread
// goes. A blank line holds its place while the totals load; with no total for this list, the line is left out.

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { use, useEffect, useEffectEvent, useRef } from 'react';
import { countsLine, totalFor, unreadFor } from '@/features/items/item-counts';
import type { ItemScope } from '@/features/items/items-query';
import { useIsHydrated } from '@/lib/hooks/use-is-hydrated';
import { useNow } from '@/lib/hooks/use-now';
import { isMotionReduced } from '@/lib/preferences/reduced-motion';
import { tokenEasing } from '@/lib/token-easing';
import { useNewestArticle } from '../_hooks/use-newest-article';
import type { FeedStatus } from '../_lib/feed-status';
import { useLibrarySource } from '../_lib/library-source';
import { ListRefreshContext } from '../_lib/list-refresh';
import { UnreadCountContext } from '../_lib/unread-count';
import { LocalTime } from './local-time';

// Where the title takes a line of its own (list-header.tsx), the count follows it onto the next.
const COUNT_CELL = '@max-[16em]:col-span-3 @max-[16em]:col-start-1 @max-[16em]:row-start-3';

interface CountsLineProps {
    scope: ItemScope;
    // The feed's health (null: healthy or not a feed page).
    status: FeedStatus | null;
    // The list's "Unread" filter is on.
    filtered: boolean;
    className: string;
}

export function CountsLine({ scope, status, filtered, className }: CountsLineProps) {
    const source = useLibrarySource();
    const { data: categories, isPending: categoriesPending } = useQuery(source.categories);
    const { data: subscriptions } = useQuery(source.subscriptions);
    const { data: counts, isPending: countsPending } = useQuery(source.counts);
    // The line waits for both reads (an unread count not yet known must not say "All caught up"), and for hydration: counts
    // that landed before this page hydrated would make its first paint differ from the server's.
    const isHydrated = useIsHydrated();
    const { isLost } = use(UnreadCountContext);
    // The articles are from before a refresh that failed, so the line says from when, in the total's place.
    const { failure } = use(ListRefreshContext);
    const linePending = !isHydrated || countsPending || categoriesPending;
    const unread = categories ? unreadFor(scope, categories) : 0;
    // A guest's page only reaches 30 days back, so its quiet feed says how far it looked.
    const isQuietFeed = isHydrated && counts !== undefined && totalFor(scope, counts) === 0 && source.isGuest && scope.kind === 'feed';
    const counted = counts && categories && (isQuietFeed ? 'No articles in the last 30 days' : countsLine(unread, totalFor(scope, counts), { filtered }));
    // The line's text stays countsLine's; only its "N unread" start is set in bold ink.
    const unreadLead = `${unread.toLocaleString()} unread`;
    // "All caught up" and its total, which a narrow header leaves out: on two lines it would push the list down.
    const [caughtUp, caughtUpTotal] = counted?.split(' · ') ?? [];
    const afterUnread = unread > 0 && counted?.startsWith(unreadLead) ? counted.slice(unreadLead.length) : null;
    const caughtUpRef = useRef<HTMLSpanElement>(null);
    const lastUnread = useRef<number | null>(null);
    const client = useQueryClient();
    // Shown again, the page is first drawn as it was left; the cache knows what was read meanwhile.
    const unreadNow = useEffectEvent(() => {
        const list = client.getQueryData(source.categories.queryKey);

        return list ? unreadFor(scope, list) : unread;
    });

    // Unread reaching 0 while the page is open (never on load): "All caught up" stamps on and the logo's dot hops once.
    useEffect(() => {
        if (linePending)
            return;

        const was = lastUnread.current;

        lastUnread.current = unreadNow();

        if (was !== null && was > 0 && unread === 0)
            celebrateCaughtUp(caughtUpRef.current);
    }, [unread, linePending]);

    // What was read while the reader was on another page is no news here.
    useEffect(() => () => {
        lastUnread.current = null;
    }, []);

    const newestSortAt = useNewestArticle(scope);
    const now = useNow();
    const staleEnding = status?.kind === 'stale' && newestSortAt !== undefined && now !== null;
    // The front page without feeds says so itself (NoFeeds), as the server already knows.
    const hasNoFeeds = scope.kind === 'all' && subscriptions?.subscriptions.length === 0;

    // Kept empty when a read failed, so nothing below moves when it comes in.
    if (hasNoFeeds || !(linePending || !counts || !categories || counted || staleEnding))
        return null;

    return (
        <p className={`col-start-2 row-start-2 min-w-0 text-meta text-muted ${COUNT_CELL} ${className} ${isLost ? 'max-sm:hidden' : ''}`}>
            {isLost ? (
                // As the sidebar's rows show it; the note beside them has the words.
                <>
                    <span aria-hidden="true">? unread</span>
                    <span className="sr-only">Unread count didn’t load</span>
                </>
            ) : linePending ? (
                <span aria-hidden="true">&nbsp;</span>
            ) : (
                <>
                    {afterUnread !== null ? (
                        <>
                            <span className="font-semibold whitespace-nowrap text-ink">{unreadLead}</span>
                            {failure ? <> · From <LocalTime iso={failure.from} style="recent" /></> : <span className="max-sm:hidden">{afterUnread}</span>}
                        </>
                    ) : (
                        <span ref={caughtUpRef} className="inline-block origin-left">
                            {caughtUp}
                            {caughtUpTotal && <span className="@max-[20em]:hidden"> · {caughtUpTotal}</span>}
                        </span>
                    )}
                    {staleEnding && (
                        <>
                            {counted && ' '}
                            <span className="inline-block max-w-full">
                                {counted && '· '}
                                {newestSortAt ? (
                                    <>
                                        last new article <LocalTime iso={newestSortAt} style="day" />
                                    </>
                                ) : (
                                    'no articles yet'
                                )}
                            </span>
                        </>
                    )}
                </>
            )}
        </p>
    );
}

// A Play moment: the line stamps on (from 115%, turned -3°, 400ms) and the header logo's dot hops (450ms), both on the
// spring. Reduced motion: the line fades in, the dot stays still.
function celebrateCaughtUp(line: HTMLElement | null) {
    if (isMotionReduced()) {
        line?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150 });

        return;
    }

    line?.animate([{ opacity: 0, scale: '1.15', rotate: '-3deg' }, { opacity: 1, scale: '1', rotate: '0deg' }], { duration: 400, easing: tokenEasing('spring') });
    document.querySelector('header [data-logo-dot]')?.animate([{ scale: '1' }, { scale: '1.6', offset: 0.4 }, { scale: '1' }], { duration: 450, easing: tokenEasing('spring') });
}
