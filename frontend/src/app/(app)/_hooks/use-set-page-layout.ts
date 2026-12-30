'use client';

// Setting a page's layout (or, from Settings' selection, several, all feeds in one request): shown at once and said, one
// save per page in flight, and a failed save goes back to the layout the server last accepted.

import { UNCATEGORIZED, type ApiErrorCode, type PageLayout } from '@frontpage/shared';
import { useQueryClient } from '@tanstack/react-query';
import { use, useRef } from 'react';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import type { ScopeIds } from '@/features/items/items-query';
import { layoutName } from '@/features/items/page-layouts';
import { usePreferencesWrite } from '@/features/preferences/hooks/use-preferences-write';
import { preferencesQuery } from '@/features/preferences/preferences-query';
import { subscriptionsQuery } from '@/features/subscriptions/subscriptions-query';
import type { RequestFailure } from '@/lib/api/browser';
import { failureMessage } from '@/lib/failure-message';
import { useReaderNavStore } from '../_lib/reader-nav-store';
import { doneWords } from '../_lib/layout-words';
import { readLayoutSources, resolveLayout, StartLayoutContext } from '../_lib/resolve-layout';

// A list whose rows keep their own layout (categories, subscriptions), by row id.
interface LayoutList {
    showLayout: (id: string, layout: PageLayout | null) => void;
    setLayout: (id: string, layout: PageLayout | null) => Promise<RequestFailure | null>;
    reload: () => Promise<void>;
}

interface FeedLayoutList extends LayoutList {
    // Resolves to why one of them wasn't saved (null: it was).
    setLayouts: (ids: string[], layout: PageLayout | null) => Promise<(id: string) => RequestFailure | null>;
}

// One layout on one page: shown only, or shown and saved.
interface LayoutWrite {
    show: () => void;
    set: () => Promise<RequestFailure | null>;
}

// A run of saves that ended refused: what it last sent, and the page's own layout as the server last accepted it.
interface LayoutFailure { failure: RequestFailure; attempted: PageLayout | null; confirmed: PageLayout | null }

// Several categories' saves at a time: a selection of up to 100 sends its PATCHes a few at once.
const PARALLEL_SAVES = 4;

// A refusal because the page itself is gone: the toast says so instead of "Back to …".
const GONE: Partial<Record<ApiErrorCode, string>> = {
    category_not_found: 'That category doesn’t exist anymore.',
    subscription_not_found: 'You don’t follow that feed anymore.',
};

export function useSetPageLayout({ categories, subscriptions }: { categories: LayoutList; subscriptions: FeedLayoutList }) {
    const client = useQueryClient();
    const toasts = useFeedbackActions();
    const preferences = usePreferencesWrite();
    const readerNav = useReaderNavStore();
    const startLayout = use(StartLayoutContext);
    // Each page's save in flight, which a press meanwhile joins.
    const saving = useRef(new Map<string, Promise<boolean>>());

    // All Items has no parent to go back to: until a layout is picked, the one it starts with stands in.
    function ownLayout(scope: ScopeIds) {
        const { own, layout } = resolveLayout(scope, readLayoutSources(client, startLayout));

        return scope.kind === 'all' ? layout : own;
    }

    function subscriptionIdOf(feedId: string): string | undefined {
        return client.getQueryData(subscriptionsQuery.queryKey)?.subscriptions.find((entry) => entry.feedId === feedId)?.id;
    }

    // Where the page keeps its own layout. None for All Items with no layout (it has no parent to follow), or for a
    // feed no longer followed.
    function writeFor(scope: ScopeIds, layout: PageLayout | null): LayoutWrite | null {
        if (scope.kind === 'all')
            return layout && { show: () => preferences.show({ layout }), set: () => preferences.save({ layout }) };

        if (scope.kind === 'category' && scope.id === UNCATEGORIZED)
            return { show: () => preferences.show({ uncategorizedLayout: layout }), set: () => preferences.save({ uncategorizedLayout: layout }) };

        if (scope.kind === 'category')
            return { show: () => categories.showLayout(scope.id, layout), set: () => categories.setLayout(scope.id, layout) };

        const id = subscriptionIdOf(scope.id);

        return id ? { show: () => subscriptions.showLayout(id, layout), set: () => subscriptions.setLayout(id, layout) } : null;
    }

    // As the API answers before the first pick.
    function showNothingPicked() {
        client.setQueryData(preferencesQuery.queryKey, (known) => known && { preferences: { ...known.preferences, layout: 'list' as const, isLayoutPicked: false } });
    }

    // The words for a page that is gone, if one of the failures says so: the lists that still show it are read again.
    function reloadIfGone(failures: RequestFailure[]): string | undefined {
        const gone = failures.flatMap(({ code }) => (code && GONE[code]) ?? [])[0];

        if (gone) {
            void categories.reload();
            void subscriptions.reload();
        }

        return gone;
    }

    // A page gone elsewhere takes no layout (a 404 isn't retryable, so fail offers no Try again).
    function showFailure(scope: ScopeIds, failure: RequestFailure, retry: () => void, refocus?: () => void) {
        const gone = reloadIfGone([failure]);

        toasts.fail(failure, {
            lead: 'Layout not saved',
            // What shows now, then why (offline, no answer, our side), as the read actions say it.
            message: gone ? undefined : `Back to ${layoutName(resolveLayout(scope, readLayoutSources(client, startLayout)).layout)}.`,
            reason: gone ?? failureMessage(failure, {}),
            retry,
            afterRetry: refocus,
            refocus,
        });
    }

    // When a save answers, the layout showing then is sent if it differs: it is what the reader wants now, whatever
    // happened to the one before. `confirmed`: the page's own layout as the server last accepted it (All Items' null: never picked).
    // `first`: what sends the layout this time, if not the page's own request.
    const saveFrom = async (
        scope: ScopeIds,
        layout: PageLayout | null,
        confirmed: PageLayout | null,
        first?: LayoutWrite['set'],
    ): Promise<LayoutFailure | null> => {
        const failure = await (first ?? writeFor(scope, layout)?.set)?.();
        const showing = ownLayout(scope);
        const saved = failure ? confirmed : layout;

        if (showing !== layout)
            return saveFrom(scope, showing, saved);

        return failure ? { failure, attempted: layout, confirmed: saved } : null;
    };

    // One save per page in flight: a press meanwhile only shows, and resolves with that save. Resolves false when it
    // failed, with the page back on the layout the server last accepted. `onFailed`: who tells the reader (one toast for
    // a selection's pages), in place of this page's own toast. `first`: as saveFrom takes it.
    const save = (
        scope: ScopeIds,
        layout: PageLayout | null,
        refocus?: () => void,
        onFailed?: (failure: RequestFailure) => void,
        first?: LayoutWrite['set'],
    ): Promise<boolean> => {
        const page = pageKey(scope);
        const running = saving.current.get(page);

        // Whatever list is on screen keeps the row at its top in place if this change redraws it (ArticleList takes the
        // anchor); one it leaves alone lets the anchor go a frame later.
        readerNav.getState().captureLayoutAnchor();

        if (running) {
            writeFor(scope, layout)?.show();

            return running;
        }

        const saves = saveFrom(scope, layout, resolveLayout(scope, readLayoutSources(client, startLayout)).own, first);

        async function settle() {
            const failed = await saves;

            saving.current.delete(page);

            if (!failed)
                return true;

            readerNav.getState().captureLayoutAnchor();

            if (scope.kind === 'all' && failed.confirmed === null)
                showNothingPicked();
            else
                writeFor(scope, failed.confirmed)?.show();

            if (onFailed) {
                onFailed(failed.failure);
            } else {
                showFailure(scope, failed.failure, () => void save(scope, failed.attempted, refocus), refocus);
            }

            return false;
        }

        const done = settle();

        saving.current.set(page, done);

        return done;
    };

    // null: "Same as" the page's parent. Resolves false when the save failed (the page is already back by then).
    // `refocus`: where focus goes when a failed save's toast closes from under it (Close, Try again).
    const setPageLayout = async (scope: ScopeIds, layout: PageLayout | null, refocus?: () => void): Promise<boolean> => {
        if (!writeFor(scope, layout))
            return false;

        const saved = save(scope, layout, refocus);
        const { lead, message } = doneWords(scope, layout, readLayoutSources(client, startLayout));

        toasts.announce(`${lead} ${message}`);

        return saved;
    };

    // Every page shows the layout at once: the feeds are saved in one request, the others a few at a time. `said` is the one
    // line that says so. Those that failed are back on their own layouts, and one toast offers to try them again.
    const setPageLayouts = async (scopes: ScopeIds[], layout: PageLayout | null, said: string): Promise<void> => {
        const pages = scopes.filter((scope) => writeFor(scope, layout));
        const failed: ScopeIds[] = [];
        const failures: RequestFailure[] = [];
        // One whose own save is on its way only shows, and joins that.
        const feedIds = new Map<ScopeIds, string>(pages.flatMap((scope) => {
            const id = scope.kind === 'feed' && !saving.current.has(pageKey(scope)) && subscriptionIdOf(scope.id);

            return id ? [[scope, id] as const] : [];
        }));
        const others = pages.filter((scope) => !feedIds.has(scope));
        let next = 0;

        toasts.announce(said);

        async function saveOne(scope: ScopeIds, first?: LayoutWrite['set']) {
            if (!(await save(scope, layout, undefined, (failure) => failures.push(failure), first)))
                failed.push(scope);
        }

        async function worker() {
            while (next < others.length) {
                next += 1;
                await saveOne(others[next - 1]!);
            }
        }

        // In a moment, not now: each feed first notes the layout it has, to go back to.
        const feedsSaved = Promise.resolve().then(() => (feedIds.size > 0 ? subscriptions.setLayouts([...feedIds.values()], layout) : null));

        await Promise.all([
            ...[...feedIds].map(([scope, id]) => saveOne(scope, async () => (await feedsSaved)?.(id) ?? null)),
            ...Array.from({ length: Math.min(PARALLEL_SAVES, others.length) }, worker),
        ]);

        const [failure] = failures;

        if (failure)
            toasts.fail(failure, {
                lead: 'Layout not saved',
                message: `${failed.length === 1 ? '1 page is' : `${failed.length} pages are`} back on ${failed.length === 1 ? 'its' : 'their'} layout.`,
                reason: reloadIfGone(failures) ?? failureMessage(failure, {}),
                retry: () => void setPageLayouts(failed, layout, said),
            });
    };

    return { setPageLayout, setPageLayouts };
}

// One key per page, for its save in flight.
function pageKey(scope: ScopeIds): string {
    return scope.kind === 'all' ? 'all' : `${scope.kind}:${scope.id}`;
}
