// The bar over the foot of a list page. Offline waits for the connection and recovers by itself, then says it is back for a
// moment; a refresh that failed is the reader's to retry. × hides either until that problem is over.

import { useQueryClient } from '@tanstack/react-query';
import { use, useEffect, useEffectEvent, useRef, useState } from 'react';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { PageBar } from '@/components/feedback/page-bar';
import { useOnline } from '@/lib/hooks/use-online';
import { ITEM_COUNTS_KEY } from '@/lib/query/keys';
import { focusPageHeading } from '../_lib/focus-page-heading';
import { ListRefreshContext } from '../_lib/list-refresh';
import { LocalTime } from './local-time';

// How long "Back online" shows.
export const BACK_ONLINE_MS = 3_000;
// A connection that drops again this soon is the same outage, so a bar the reader closed stays closed.
export const SAME_OUTAGE_MS = 30_000;

export function StatusBar() {
    const client = useQueryClient();
    const online = useOnline();
    const { isListShown, failure, refresh } = use(ListRefreshContext);
    const { announce } = useFeedbackActions();
    const [isOfflineClosed, setIsOfflineClosed] = useState(false);
    const [isJustBack, setIsJustBack] = useState(false);
    const [closedFailure, setClosedFailure] = useState<number | null>(null);
    const [isRetrying, setIsRetrying] = useState(false);
    const lastBackAt = useRef<number | null>(null);

    // What never loaded is read again, the counts, and a list whose refresh failed; a read already under way is joined.
    function recover() {
        void client.refetchQueries(
            {
                type: 'active',
                predicate: ({ state, queryKey }) => (state.status === 'error' && state.data === undefined) || queryKey[0] === ITEM_COUNTS_KEY[0],
            },
            { cancelRefetch: false },
        );

        if (failure)
            void refresh();
    }

    // Said as it happens, never for a page opened offline: the bar arrives already filled, so a live region on it is often
    // not read.
    const onOffline = useEffectEvent(() => {
        const isSameOutage = lastBackAt.current !== null && Date.now() - lastBackAt.current < SAME_OUTAGE_MS;

        setIsJustBack(false);

        if (isSameOutage && isOfflineClosed)
            return;

        setIsOfflineClosed(false);

        if (isListShown)
            announce('You’re offline.');
    });

    const onOnline = useEffectEvent(() => {
        lastBackAt.current = Date.now();
        recover();

        if (!isListShown || isOfflineClosed)
            return;

        setIsJustBack(true);
        announce('Back online.');
    });

    useEffect(() => {
        const wentOffline = () => onOffline();
        const cameBack = () => onOnline();

        window.addEventListener('offline', wentOffline);
        window.addEventListener('online', cameBack);

        return () => {
            window.removeEventListener('offline', wentOffline);
            window.removeEventListener('online', cameBack);
        };
    }, []);

    useEffect(() => {
        if (!isJustBack)
            return;

        const timer = setTimeout(() => setIsJustBack(false), BACK_ONLINE_MS);

        return () => clearTimeout(timer);
    }, [isJustBack]);

    const failureId = failure?.id;

    useEffect(() => {
        if (failureId !== undefined)
            announce('Couldn’t refresh.');
    }, [failureId, announce]);

    // Once it works the bar goes, and its button with it: focus goes to the page's title rather than nowhere.
    async function retry() {
        setIsRetrying(true);
        await refresh();
        setIsRetrying(false);
        requestAnimationFrame(() => focusPageHeading({ href: window.location.pathname, onlyIfLost: true }));
    }

    function close(hide: () => void) {
        focusPageHeading({ href: window.location.pathname });
        hide();
    }

    if (!isListShown)
        return null;

    if (!online)
        return !isOfflineClosed && (
            <PageBar icon="offline" title="You’re offline" onClose={() => close(() => setIsOfflineClosed(true))}>
                You can read what’s already loaded
            </PageBar>
        );

    if (isJustBack)
        return <PageBar tone="success" icon="online" title="Back online">Everything works again</PageBar>;

    return failure && failure.id !== closedFailure && (
        <PageBar icon="refresh" title="Couldn’t refresh" retry={{ isBusy: isRetrying, onRetry: () => void retry() }} onClose={() => close(() => setClosedFailure(failure.id))}>
            <span className="@max-[40em]:hidden">You’re seeing articles from </span>
            <span className="@min-[40em]:hidden">Articles from </span>
            <LocalTime iso={failure.from} style="recent" />
        </PageBar>
    );
}
