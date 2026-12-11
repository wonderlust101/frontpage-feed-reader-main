'use client';

// Setting a page's layout: it shows at once with Undo, keeping the reader's place, one save per page is in flight at a time,
// and a failed save goes back to the layout the server last accepted.

import { UNCATEGORIZED, type ApiErrorCode, type PageLayout } from '@frontpage/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { isFocusInToast, useFeedbackActions } from '@/components/feedback/feedback-store';
import { UNDO_WINDOW_MS } from '@/components/feedback/toast';
import type { ToastMessage } from '@/components/feedback/toast-queue';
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

// The toast's page, and that page's own layout from before the presses the toast covers (null: it used its parent's).
interface LayoutUndo { page: string; own: PageLayout | null }

const LAYOUT_GROUP = 'layout';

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

    // Only this page's Undo goes: another page's waits behind the error. A page gone elsewhere takes no layout, so the
    // lists are read again (a 404 isn't retryable, so fail offers no Try again).
    function showFailure(scope: ItemScope, failure: RequestFailure, retry: () => void, refocus?: () => void) {
        const gone = failure.code && GONE[failure.code];

        if (toasts.groupItems<LayoutUndo>(LAYOUT_GROUP)[0]?.page === pageKey(scope))
            toasts.withdraw(LAYOUT_GROUP);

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
    // failed, with the page back on the layout the server last accepted.
    const save = (scope: ItemScope, layout: PageLayout | null, refocus?: () => void): Promise<boolean> => {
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
            showFailure(scope, failed.failure, () => void save(scope, failed.attempted, refocus), refocus);

            return false;
        }

        const done = settle();

        saving.current.set(page, done);

        return done;
    };

    // Undo takes away the toast that said what happened, so a screen reader hears what came back. Focus follows only when
    // it was in the toast: Ctrl/Cmd+Z pressed elsewhere leaves it there.
    async function undoTo(scope: ItemScope, own: PageLayout | null, refocus?: () => void) {
        const shouldFocus = isFocusInToast();

        toasts.withdraw(LAYOUT_GROUP);

        const saving = save(scope, own, refocus);

        if (shouldFocus)
            refocus?.();

        if (await saving)
            toasts.announce(`${pageName(scope, readLayoutSources(client))} back to ${layoutName(resolveLayout(scope, readLayoutSources(client)).layout)}.`);
    }

    function doneToast(scope: ItemScope, layout: PageLayout | null, backTo: PageLayout | null, refocus?: () => void): Omit<ToastMessage, 'id'> {
        return {
            tone: 'done',
            ...doneWords(scope, layout, readLayoutSources(client)),
            onUndo: () => void undoTo(scope, backTo, refocus),
            refocus,
            group: LAYOUT_GROUP,
            expiresAt: Date.now() + UNDO_WINDOW_MS,
        };
    }

    // null: "Same as" the page's parent. Resolves false when the save failed (the page is already back by then).
    // `refocus`: where focus goes when a layout toast closes from under it (Undo, Dismiss, Try again).
    const setPageLayout = async (scope: ItemScope, layout: PageLayout | null, refocus?: () => void): Promise<boolean> => {
        if (!writeFor(scope, layout))
            return false;

        const page = pageKey(scope);
        const [undo] = toasts.groupItems<LayoutUndo>(LAYOUT_GROUP);
        // The first press of a burst keeps what Undo goes back to; a press on another page takes the toast's place.
        const backTo = undo?.page === page ? undo.own : ownLayout(scope);
        const saved = save(scope, layout, refocus);

        toasts.setGroupItems(LAYOUT_GROUP, [{ page, own: backTo } satisfies LayoutUndo]);
        toasts.show(doneToast(scope, layout, backTo, refocus));

        return saved;
    };

    return setPageLayout;
}

// One key per page, for its save in flight and its Undo.
function pageKey(scope: ItemScope): string {
    return scope.kind === 'all' ? 'all' : `${scope.kind}:${scope.id}`;
}

// Each toast says which page changed, and which pages that follow it changed with it (the clause goes when none do).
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
