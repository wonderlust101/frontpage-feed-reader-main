// Coming to other rows in Settings › Subscriptions: by a link to one feed, or to another of its views.

import { useEffect, useEffectEvent, useRef } from 'react';
import { focusWhenShown } from '@/app/(app)/_lib/focus-when-shown';
import type { ReaderLibrary } from '../../../_hooks/use-reader-library';
import { feedKey } from '../_lib/focus-library-row';
import type { ManagerQuery } from '../_lib/manager-view';
import { useSettingsStore } from '../_lib/settings-store';

export function useManagerArrival({ categories, subscriptions }: ReaderLibrary, query: ManagerQuery, setQuery: (next: ManagerQuery) => void): void {
    const { actions } = useSettingsStore().getState();

    // A link with ?feed= opens on that feed: tinted, centred and its "⋯" focused, not selected, so the toolbar stays.
    // The URL then drops it, so a refresh doesn't do it again; an effect event, so the lists changing later don't either.
    const openOnFeed = useEffectEvent((id: string) => {
        const key = feedKey(id);
        const feed = subscriptions.state.subscriptions.find((entry) => entry.id === id);

        if (feed) {
            actions.clearSelection();
            actions.setSearch('');
            actions.setArrived(key);
            focusWhenShown([`[data-row-key="${CSS.escape(key)}"] .row-menu-trigger`], {
                onFound: (trigger) => {
                    trigger.closest('[data-row-key]')?.scrollIntoView({ block: 'center' });
                    trigger.focus({ preventScroll: true });
                },
            });
            actions.announce(`Showing ${feed.title} in Settings`);
        }

        setQuery(query);
    });

    useEffect(() => {
        if (query.feed && subscriptions.state.status !== 'loading' && categories.state.status !== 'loading')
            openOnFeed(query.feed);
    }, [query.feed, subscriptions.state.status, categories.state.status]);

    // A new view lists other rows, so nothing picked in the last one stays picked out of sight, however the view changed
    // (a tab, the sheet, a "2 feeds" link, Back). A ref, not the first render, so a page Next hides and shows keeps it.
    const shownView = useRef(query.view);

    useEffect(() => {
        if (shownView.current === query.view)
            return;

        shownView.current = query.view;
        actions.setArrived(null);
        actions.clearSelection();
    }, [query.view, actions]);
}
