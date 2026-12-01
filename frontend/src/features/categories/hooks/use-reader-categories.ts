'use client';

// The one owner of a signed-in reader's categories in the browser. Create and rename wait for the server; recolor and
// delete show at once and roll back if it refuses. Delete offers Undo. Coming back to the tab refreshes the list, at most every 30 seconds
// and never over a write still in flight, since a list read before that write finished would bring old data back.

import type {
    CategoriesUndo,
    CategoryColor,
    CategoryListResponse,
    CategoryResponse,
    CategoryUndo,
    DeleteCategoryResponse,
    RestoreCategoriesResponse,
} from '@frontpage/shared';
import { useRouter } from 'next/navigation';
import { useEffect, useEffectEvent, useReducer, useRef, useState } from 'react';
import type { IconName } from '@/components/ui/icon';
import { UNDO_WINDOW_MS } from '@/components/ui/toast';
import { isTypingTarget } from '@/lib/typing-target';
import { categoryRequest, type RequestFailure, type RequestResult } from '../categories-client';
import { categoryErrorMessage, isNameProblem } from '../category-errors';
import type { FormProblem } from '../components/category-form';
import type { CreateResult } from '../components/new-category';
import { fieldOrNone } from '../fields';
import { focusCategoryRow } from '../focus-category-row';
import { isNameTaken } from '../library';
import { initReaderCategories, joinNames, READER_HOME, readerCategoriesReducer, readerCategoryHref, type ReaderCategory } from '../reader-categories';

// A new id per toast remounts it, so its Undo timer starts again.
export type CategoryToast = {
    id: number;
    tone: 'done' | 'error';
    icon?: IconName;
    lead: string;
    message: string;
    onUndo?: () => void;
    onRetry?: () => void;
    // Where focus goes when the toast is closed from inside it: the first of these rows still on screen.
    focusAfter: string[];
    // A delete toast's categories: deletes made while it shows join it, so one Undo brings them all back.
    deleted?: DeletedCategory[];
    // When a delete toast's Undo runs out, and how long it shows: the full window, or what was left of it when it comes
    // back from behind an error.
    expiresAt?: number;
    windowMs?: number;
};

// `undo` is null when too many feeds moved to list them; that category can't come back.
type DeletedCategory = { category: ReaderCategory; undo: CategoryUndo | null; feedsMoved: boolean };

type FailureOptions = {
    lead?: string;
    // Where Try again leaves focus, when not on the category's own row.
    focus?: string[];
};

type Method = Parameters<typeof categoryRequest>[0];

const REFRESH_INTERVAL_MS = 30_000;

// What the server would answer for a taken name, caught first from the list in memory.
const NAME_TAKEN: FormProblem = { message: categoryErrorMessage({ status: 409, code: 'category_name_taken', retryable: false }), onField: true };

function formProblem(failure: RequestFailure): FormProblem {
    return { message: categoryErrorMessage(failure), onField: isNameProblem(failure) };
}

export function useReaderCategories(initial: CategoryListResponse | null) {
    const router = useRouter();
    const [state, dispatch] = useReducer(readerCategoriesReducer, initial, initReaderCategories);
    const [toast, setToastState] = useState<CategoryToast | null>(null);
    // The toast on screen, readable from async work, and a delete toast waiting behind an error (one toast at a time).
    const toastRef = useRef<CategoryToast | null>(null);
    const queuedRef = useRef<CategoryToast | null>(null);
    // `generation` counts writes, so a refresh can tell that one started after it did.
    const sync = useRef({ pending: 0, generation: 0, lastRefresh: 0, toastId: 0 });

    const refreshOnReturn = useEffectEvent(() => {
        if (document.visibilityState === 'visible')
            void refresh();
    });

    useEffect(() => {
        // The server's list is fresh on load, so the first refresh waits the full interval.
        sync.current.lastRefresh = Date.now();
        document.addEventListener('visibilitychange', refreshOnReturn);

        return () => document.removeEventListener('visibilitychange', refreshOnReturn);
    }, []);

    useEffect(() => {
        // The waiting delete's Undo still answers Ctrl/Cmd + Z, as the Undo on screen would.
        function undoQueued(event: KeyboardEvent) {
            const queued = queuedRef.current;
            const isUndoKey = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z';

            if (!queued?.onUndo || toastRef.current?.onUndo || !isUndoKey || isTypingTarget(event.target) || (queued.expiresAt ?? 0) < Date.now())
                return;

            event.preventDefault();
            queued.onUndo();
        }

        window.addEventListener('keydown', undoQueued);

        return () => window.removeEventListener('keydown', undoQueued);
    }, []);

    function setToast(next: CategoryToast | null) {
        toastRef.current = next;
        setToastState(next);
    }

    function signIn() {
        router.push(`/sign-in?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
    }

    async function send<T>(method: Method, path: string, body?: unknown): Promise<RequestResult<T>> {
        sync.current.pending += 1;
        sync.current.generation += 1;

        const result = await categoryRequest<T>(method, path, body);

        sync.current.pending -= 1;

        if (result.failure?.status === 401)
            signIn();

        return result;
    }

    async function refresh(force = false) {
        const { pending, generation, lastRefresh } = sync.current;
        const now = Date.now();

        if (pending > 0 || (!force && now - lastRefresh < REFRESH_INTERVAL_MS))
            return;

        sync.current.lastRefresh = now;

        const { data, failure } = await categoryRequest<CategoryListResponse>('GET', '');

        if (failure?.status === 401)
            signIn();

        const isStillCurrent = sync.current.generation === generation && sync.current.pending === 0;

        if (data && isStillCurrent)
            dispatch({ type: 'loaded', list: data });
    }

    function nextToastId(): number {
        sync.current.toastId += 1;

        return sync.current.toastId;
    }

    // One toast at a time, each with one story. An error arriving while a delete can still be undone shows alone, and
    // the delete toast waits behind it (closeToast brings it back), so a failed save never takes away the way back.
    function showToast(next: Omit<CategoryToast, 'id'>) {
        const current = toastRef.current;

        if (next.tone === 'error' && current?.deleted && current.onUndo)
            queuedRef.current = current;

        setToast({ ...next, id: nextToastId() });
    }

    // Closing an error brings back the delete toast waiting behind it, with the time it had left.
    function closeToast() {
        const current = toastRef.current;
        const queued = queuedRef.current;

        setToast(null);

        if (current?.tone !== 'error' || !queued)
            return;

        queuedRef.current = null;

        const left = (queued.expiresAt ?? 0) - Date.now();

        if (left > 0)
            setToast({ ...queued, id: nextToastId(), windowMs: left });
    }

    // A 401 has already sent the reader to sign in, so it shows nothing; a refusal that retrying can't fix has no retry.
    function showFailure(category: ReaderCategory, message: string, failure: RequestFailure, retry: () => void, options: FailureOptions = {}) {
        if (failure.status === 401)
            return;

        const { lead = 'Not saved.', focus = [readerCategoryHref(category.id), READER_HOME] } = options;

        function retryNow() {
            const shouldFocus = isFocusInToast();

            closeToast();
            retry();

            if (shouldFocus)
                focusCategoryRow(...focus);
        }

        // With Try again on offer, a server hiccup needs no explanation; being offline, or a refusal, does.
        const reason = failure.retryable && !failure.offline ? '' : ` ${categoryErrorMessage(failure)}`;

        showToast({
            tone: 'error',
            lead,
            message: `${message}${reason}`,
            onRetry: failure.retryable ? retryNow : undefined,
            focusAfter: [readerCategoryHref(category.id), READER_HOME],
        });
    }

    // Strictly inside the toast: when its time runs out focus is never there, so an expiring toast moves nothing.
    function dismissToast() {
        if (toast && document.activeElement?.closest('.toast'))
            focusCategoryRow(...toast.focusAfter);

        closeToast();
    }

    // An inline error is now the news, so an earlier error toast would only compete with it.
    function clearErrorToast() {
        if (toastRef.current?.tone === 'error')
            closeToast();
    }

    async function create(name: string, color: CategoryColor | null): Promise<CreateResult> {
        if (isNameTaken(state, name)) {
            clearErrorToast();

            return { error: NAME_TAKEN };
        }

        const { data, failure } = await send<CategoryResponse>('POST', '', { name, color });

        if (failure) {
            clearErrorToast();

            return { error: formProblem(failure) };
        }

        dispatch({ type: 'created', category: data.category });

        // The list never loaded, so the new category is all the panel knows; fetch the rest.
        if (state.status === 'error')
            void refresh(true);

        return { href: readerCategoryHref(data.category.id) };
    }

    // Resolves to why the name wasn't saved, or nothing when it was. The inline form keeps a refused name for another try.
    async function rename(category: ReaderCategory, name: string): Promise<FormProblem | undefined> {
        if (isNameTaken(state, name, category.id)) {
            clearErrorToast();

            return NAME_TAKEN;
        }

        const { data, failure } = await send<CategoryResponse>('PATCH', `/${category.id}`, { name });

        if (failure) {
            if (failure.code === 'category_not_found')
                void refresh(true);

            clearErrorToast();

            return formProblem(failure);
        }

        dispatch({ type: 'renamed', id: category.id, name: data.category.name });

        return undefined;
    }

    // The response isn't applied: the color is already showing, and an older answer must not undo a newer pick.
    async function recolor(category: ReaderCategory, color: CategoryColor | null) {
        dispatch({ type: 'recolored', id: category.id, color });

        const { failure } = await send<CategoryResponse>('PATCH', `/${category.id}`, { color });

        if (!failure)
            return;

        // Deleted elsewhere: the refresh drops it, which says more than an error.
        if (failure.code === 'category_not_found') {
            void refresh(true);

            return;
        }

        dispatch({ type: 'recolorFailed', id: category.id, attempted: color, previous: category.color });

        const kept = category.color ? `is still ${fieldOrNone(category.color).name}` : 'still has no color';
        const missed = color ? `, not ${fieldOrNone(color).name}` : '';

        showFailure(category, `${category.name} ${kept}${missed}.`, failure, () => void recolor(category, color));
    }

    async function remove(category: ReaderCategory) {
        // Where Try again leaves focus if it deletes the row after all: its neighbor, as a confirmed delete does.
        const index = state.categories.findIndex((entry) => entry.id === category.id);
        const neighbor = state.categories[index + 1] ?? state.categories[index - 1];
        const focusAfterRetry = neighbor ? [readerCategoryHref(neighbor.id), READER_HOME] : [READER_HOME];

        dispatch({ type: 'removed', id: category.id });

        const { data, failure } = await send<DeleteCategoryResponse>('DELETE', `/${category.id}`);

        if (failure) {
            if (failure.code === 'category_not_found') {
                void refresh(true);

                return;
            }

            dispatch({ type: 'reinserted', category });
            showFailure(category, `${category.name}. It's back in the list.`, failure, () => void remove(category), {
                lead: "Couldn't delete",
                focus: focusAfterRetry,
            });

            return;
        }

        // `undo` is null only when too many feeds moved to list them, so feeds did move.
        const { undo } = data;
        const feedsMoved = undo === null || undo.feedIds.length > 0;

        if (feedsMoved)
            dispatch({ type: 'feedsMoved', unread: category.unread });

        // Joins a delete toast still showing (or waiting behind an error), so a second delete doesn't take the first one's
        // Undo away. A new toast restarts the time to undo.
        const earlier = toastRef.current?.deleted ?? queuedRef.current?.deleted ?? [];

        queuedRef.current = null;
        // Oldest first: restore relies on it to put back two categories that ended up with the same position in order.
        setToast(deleteToast([...earlier, { category, undo, feedsMoved }], nextToastId()));
    }

    function deleteToast(deleted: DeletedCategory[], id: number): CategoryToast {
        const restorable = deleted.flatMap(({ category, undo }) => (undo ? [{ category, undo }] : []));
        const feedsLine = deleted.some((entry) => entry.feedsMoved) ? ` ${deleted.length > 1 ? 'Their' : 'Its'} feeds are in Uncategorized.` : '';

        return {
            id,
            tone: 'done',
            icon: 'delete',
            lead: 'Deleted',
            message: `${joinNames(deleted.map((entry) => entry.category.name))}.${feedsLine}`,
            onUndo: restorable.length > 0 ? () => void restore(restorable) : undefined,
            // The deleted rows are gone, so All items.
            focusAfter: [READER_HOME],
            deleted,
            expiresAt: Date.now() + UNDO_WINDOW_MS,
        };
    }

    // One request puts them all back, in their original order (one request per category could land in any order and
    // shuffle them). The refresh then corrects the counts, since only feeds still Uncategorized move back with them.
    async function restore(entries: { category: ReaderCategory; undo: CategoryUndo }[]) {
        const shouldFocus = isFocusInToast();

        // Only the delete toast goes: an Undo by shortcut from behind an error leaves the error on screen.
        if (toastRef.current?.deleted)
            setToast(null);

        queuedRef.current = null;

        const result = await send<RestoreCategoriesResponse>('POST', '/restore', { deleted: entries.map((entry) => entry.undo) } satisfies CategoriesUndo);
        const back = new Map(result.data?.categories.map((category) => [category.id, category]));
        const refusals = new Map(result.data?.failed.map((refusal) => [refusal.id, refusal.code]));

        for (const entry of entries) {
            const category = back.get(entry.category.id);

            if (category)
                dispatch({ type: 'reinserted', category: { ...category, unread: entry.category.unread } });
        }

        void refresh(true);

        // Either the request failed as a whole (offline, server error), or the server named the ones it couldn't put back.
        const failed = result.failure ? entries : entries.filter((entry) => refusals.has(entry.category.id));
        const [firstFailed] = failed;

        if (firstFailed) {
            const failure: RequestFailure = result.failure ?? { status: 409, code: refusals.get(firstFailed.category.id), retryable: false };
            const names = joinNames(failed.map((entry) => entry.category.name));

            showFailure(firstFailed.category, `${names}.`, failure, () => void restore(failed), { lead: "Couldn't restore" });

            return;
        }

        if (shouldFocus)
            focusCategoryRow(...entries.map((entry) => readerCategoryHref(entry.category.id)));
    }

    return {
        state,
        toast,
        dismissToast,
        create,
        rename,
        recolor,
        remove,
        reload: () => refresh(true),
    };
}

// Undo and Try again remove the toast under the reader's focus. It is only moved when it was there (or nowhere, as after
// a click in Safari), never when Ctrl/Cmd + Z was pressed from somewhere else on the page.
function isFocusInToast(): boolean {
    const active = document.activeElement;

    return !active || active === document.body || active.closest('.toast') !== null;
}
