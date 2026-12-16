'use client';

// Setting a page's layout (or, from Settings' selection, several): shown at once and said, one save per page in flight,
// and a failed save goes back to the layout the server last accepted.

import { UNCATEGORIZED, type ApiErrorCode, type PageLayout } from '@frontpage/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import type { ItemScope } from '@/features/items/items-query';
import { usePreferencesWrite } from '@/features/preferences/hooks/use-preferences-write';
import { subscriptionsQuery } from '@/features/subscriptions/subscriptions-query';
import type { RequestFailure } from '@/lib/api/browser';
import { failureMessage } from '@/lib/failure-message';
import { useReaderNavStore } from '../_lib/reader-nav-store';
import { ALL_ITEMS_NAME, layoutName, pageName, possessive, readLayoutSources, resolveLayout, type LayoutSources } from '../_lib/resolve-layout';

// A list whose rows keep their own layout (categories, subscriptions), by row id.
interface LayoutList {
    showLayout: (id: string, layout: PageLayout | null) => void;
    setLayout: (id: string, layout: PageLayout | null) => Promise<RequestFailure | null>;
    reload: () => Promise<void>;
}

// One layout on one page: shown only, or shown and saved.
interface LayoutWrite {
    show: () => void;
    set: () => Promise<RequestFailure | null>;
}

// A run of saves that ended refused: what it last sent, and the page's own layout as the server last accepted it.
interface LayoutFailure { failure: RequestFailure; attempted: PageLayout | null; confirmed: PageLayout | null }

// Several pages' saves at a time: a selection of up to 1000 feeds sends its PATCHes a few at once.
const PARALLEL_SAVES = 4;

// A refusal because the page itself is gone: the toast says so instead of "Back to …".
const GONE: Partial<Record<ApiErrorCode, string>> = {
    category_not_found: 'That category no longer exists.',
    subscription_not_found: 'You no longer follow that feed.',
};

export function useSetPageLayout({ categories, subscriptions }: { categories: LayoutList; subscriptions: LayoutList }) {
    const client = useQueryClient();
    const toasts = useFeedbackActions();
    const preferences = usePreferencesWrite();
    const readerNav = useReaderNavStore();
    // Each page's save in flight, which a press meanwhile joins.
    const saving = useRef(new Map<string, Promise<boolean>>());

    function ownLayout(scope: ItemScope) {
        return resolveLayout(scope, readLayoutSources(client)).own;
    }

    // Where the page keeps its own layout. None for All items with no layout (it has no parent to follow), or for a
    // feed no longer followed.
    function writeFor(scope: ItemScope, layout: PageLayout | null): LayoutWrite | null {
        if (scope.kind === 'all')
            return layout && { show: () => preferences.showLayout({ layout }), set: () => preferences.setLayout({ layout }) };

        if (scope.kind === 'category' && scope.id === UNCATEGORIZED)
            return { show: () => preferences.showLayout({ uncategorizedLayout: layout }), set: () => preferences.setLayout({ uncategorizedLayout: layout }) };

        if (scope.kind === 'category')
            return { show: () => categories.showLayout(scope.id, layout), set: () => categories.setLayout(scope.id, layout) };

        const subscription = client.getQueryData(subscriptionsQuery.queryKey)?.subscriptions.find((entry) => entry.feedId === scope.id);

        if (!subscription)
            return null;

        return { show: () => subscriptions.showLayout(subscription.id, layout), set: () => subscriptions.setLayout(subscription.id, layout) };
    }

    // A page gone elsewhere takes no layout, so the lists are read again (a 404 isn't retryable, so fail offers no Try again).
    function showFailure(scope: ItemScope, failure: RequestFailure, retry: () => void, refocus?: () => void) {
        const gone = failure.code && GONE[failure.code];

        if (gone) {
            void categories.reload();
            void subscriptions.reload();
        }

        toasts.fail(failure, {
            lead: 'Layout not saved',
            // What shows now, then why (offline, no answer, our side), as the read actions say it.
            message: gone ?? `Back to ${layoutName(resolveLayout(scope, readLayoutSources(client)).layout)}. ${failureMessage(failure, {})}`,
            retry,
            afterRetry: refocus,
            refocus,
        });
    }

    // When a save answers, the layout showing then is sent if it differs: it is what the reader wants now, whatever
    // happened to the one before. `confirmed`: the page's own layout as the server last accepted it.
    const saveFrom = async (scope: ItemScope, layout: PageLayout | null, confirmed: PageLayout | null): Promise<LayoutFailure | null> => {
        const failure = await writeFor(scope, layout)?.set();
        const showing = ownLayout(scope);
        const saved = failure ? confirmed : layout;

        if (showing !== layout)
            return saveFrom(scope, showing, saved);

        return failure ? { failure, attempted: layout, confirmed: saved } : null;
    };

    // One save per page in flight: a press meanwhile only shows, and resolves with that save. Resolves false when it
    // failed, with the page back on the layout the server last accepted. `onFailed`: who tells the reader (one toast for
    // a selection's pages), in place of this page's own toast.
    const save = (scope: ItemScope, layout: PageLayout | null, refocus?: () => void, onFailed?: (failure: RequestFailure) => void): Promise<boolean> => {
        const page = pageKey(scope);
        const running = saving.current.get(page);

        // Whatever list is on screen keeps the row at its top in place if this change redraws it (ArticleList takes the
        // anchor); one it leaves alone lets the anchor go a frame later.
        readerNav.getState().captureLayoutAnchor();

        if (running) {
            writeFor(scope, layout)?.show();

            return running;
        }

        const saves = saveFrom(scope, layout, ownLayout(scope));

        async function settle() {
            const failed = await saves;

            saving.current.delete(page);

            if (!failed)
                return true;

            readerNav.getState().captureLayoutAnchor();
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
    // `refocus`: where focus goes when a failed save's toast closes from under it (Dismiss, Try again).
    const setPageLayout = async (scope: ItemScope, layout: PageLayout | null, refocus?: () => void): Promise<boolean> => {
        if (!writeFor(scope, layout))
            return false;

        const saved = save(scope, layout, refocus);
        const { lead, message } = doneWords(scope, layout, readLayoutSources(client));

        toasts.announce(`${lead} ${message}`);

        return saved;
    };

    // Every page shows the layout at once and saves a few at a time; `said` is the one line that says so. Those that
    // failed are back on their own layouts, and one toast offers to try them again.
    const setPageLayouts = async (scopes: ItemScope[], layout: PageLayout | null, said: string): Promise<void> => {
        const pages = scopes.filter((scope) => writeFor(scope, layout));
        const failed: ItemScope[] = [];
        const failures: RequestFailure[] = [];
        let next = 0;

        toasts.announce(said);

        async function worker() {
            while (next < pages.length) {
                const scope = pages[next++]!;

                const saved = await save(scope, layout, undefined, (failure) => failures.push(failure));

                if (!saved)
                    failed.push(scope);
            }
        }

        await Promise.all(Array.from({ length: Math.min(PARALLEL_SAVES, pages.length) }, worker));

        const [failure] = failures;

        if (failure)
            toasts.fail(failure, {
                lead: 'Layout not saved',
                message: `${failed.length === 1 ? '1 page is' : `${failed.length} pages are`} back on ${failed.length === 1 ? 'its' : 'their'} layout. ${failureMessage(failure, {})}`,
                retry: () => void setPageLayouts(failed, layout, said),
            });
    };

    return { setPageLayout, setPageLayouts };
}

// One key per page, for its save in flight.
function pageKey(scope: ItemScope): string {
    return scope.kind === 'all' ? 'all' : `${scope.kind}:${scope.id}`;
}

// Each announcement says which page changed, and which pages that follow it changed with it (the clause goes when none do).
function doneWords(scope: ItemScope, layout: PageLayout | null, sources: LayoutSources): { lead: string; message: string } {
    const { layout: shown, parent } = resolveLayout(scope, sources);

    if (scope.kind === 'all')
        return { lead: ALL_ITEMS_NAME, message: `now shows ${layoutName(shown)}${followers(followingAllItems(sources))}.` };

    const ownFeeds = sources.feeds.filter((feed) => feed.layout === null && (feed.categoryId ?? UNCATEGORIZED) === scope.id).length;
    const along = scope.kind === 'category' ? followers([counted(ownFeeds, 'of its feeds', 'of its feeds')]) : '';

    if (layout === null)
        return { lead: pageName(scope, sources), message: `now shows ${possessive(parent?.name ?? ALL_ITEMS_NAME)} layout (${layoutName(shown)})${along}.` };

    return { lead: pageName(scope, sources), message: `now shows ${layoutName(shown)}${along}.` };
}

// ", and so do 2 categories and 3 feeds"; '' for none. Each part is counted() and '' when its count is 0.
function followers(parts: string[]): string {
    const named = parts.filter(Boolean);

    if (named.length === 0)
        return '';

    return `, and so ${named.length === 1 && named[0]?.startsWith('1 ') ? 'does' : 'do'} ${named.join(' and ')}`;
}

function counted(count: number, one: string, many: string): string {
    return count === 0 ? '' : `${count} ${count === 1 ? one : many}`;
}

// Categories (Uncategorized among them, when it holds a feed) and feeds that take All items' layout, directly or through
// their category.
function followingAllItems(sources: LayoutSources): string[] {
    const categoryLayout = (id: string | null) => (id === null ? sources.uncategorized : sources.categories.find((entry) => entry.id === id)?.layout ?? null);
    const categoryFollows = (id: string | null) => categoryLayout(id) === null;
    const hasUncategorized = sources.feeds.some((feed) => feed.categoryId === null);
    const categories = sources.categories.filter((entry) => entry.layout === null).length + (hasUncategorized && sources.uncategorized === null ? 1 : 0);
    const feeds = sources.feeds.filter((feed) => feed.layout === null && categoryFollows(feed.categoryId)).length;

    return [counted(categories, 'category', 'categories'), counted(feeds, 'feed', 'feeds')];
}
