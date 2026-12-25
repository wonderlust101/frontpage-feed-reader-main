// The yellow bar over the foot of a list page: the reader is offline, or the list couldn't be refreshed. Offline comes
// first, since it is why nothing can be read. × hides it until the next time it happens.

import { useQueryClient } from '@tanstack/react-query';
import { use, useEffect, useEffectEvent, useState } from 'react';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { YellowBar } from '@/components/feedback/yellow-bar';
import { useOnline } from '@/lib/hooks/use-online';
import { ITEM_COUNTS_KEY } from '@/lib/query/keys';
import { focusPageHeading } from '../_lib/focus-page-heading';
import { ListRefreshContext } from '../_lib/list-refresh';
import { LocalTime } from './local-time';

// How long Try Again shows Trying… before saying the browser is still offline. A beat, not the reads' own promise: the
// counts read pauses while offline, so it would only settle on reconnect.
export const TRY_BEAT_MS = 800;

export function StatusBar() {
    const client = useQueryClient();
    const online = useOnline();
    const { isListShown, failure, refresh } = use(ListRefreshContext);
    const { announce } = useFeedbackActions();
    const [isBusy, setIsBusy] = useState(false);
    // What came of this time offline; it starts over with the next one.
    const [offline, setOffline] = useState({ isClosed: false, isStill: false });
    const [closedFailure, setClosedFailure] = useState(0);

    if (online && (offline.isClosed || offline.isStill))
        setOffline({ isClosed: false, isStill: false });

    // Said as it happens, never for a page opened offline: the bar arrives already filled, so a live region on it is often
    // not read.
    const sayOffline = useEffectEvent(() => isListShown && announce("You're offline."));
    const failureId = failure?.id;

    useEffect(() => {
        const onOffline = () => sayOffline();

        window.addEventListener('offline', onOffline);

        return () => window.removeEventListener('offline', onOffline);
    }, []);

    useEffect(() => {
        if (failureId !== undefined)
            announce("Couldn't refresh.");
    }, [failureId, announce]);

    // What never loaded (a failed first page) is read again, and the counts, so the header catches up too.
    async function tryOffline() {
        void client.refetchQueries({
            type: 'active',
            predicate: (query) => (query.state.status === 'error' && query.state.data === undefined) || query.queryKey[0] === ITEM_COUNTS_KEY[0],
        });

        await new Promise((resolve) => setTimeout(resolve, TRY_BEAT_MS));

        if (!navigator.onLine) {
            setOffline((now) => ({ ...now, isStill: true }));
            announce('Still offline. Reconnect, then try again.');
        }
    }

    function tryAgain(read: () => Promise<void>) {
        setIsBusy(true);
        void read().finally(() => setIsBusy(false));
    }

    // The button goes with the bar, so focus moves to the page's title.
    function close(hide: () => void) {
        focusPageHeading({ href: window.location.pathname });
        hide();
    }

    if (!isListShown)
        return null;

    if (!online)
        return !offline.isClosed && (
            <YellowBar
                icon="offline"
                title={offline.isStill ? 'Still offline' : 'You’re offline'}
                isBusy={isBusy}
                onTryAgain={() => tryAgain(tryOffline)}
                onClose={() => close(() => setOffline((now) => ({ ...now, isClosed: true })))}
            >
                {offline.isStill ? 'Reconnect, then try again' : 'You can read what’s already loaded'}
            </YellowBar>
        );

    return failure && failure.id !== closedFailure && (
        <YellowBar icon="refresh" title="Couldn’t refresh" isBusy={isBusy} onTryAgain={() => tryAgain(refresh)} onClose={() => close(() => setClosedFailure(failure.id))}>
            You’re seeing articles from <LocalTime iso={failure.from} style="recent" />
        </YellowBar>
    );
}
