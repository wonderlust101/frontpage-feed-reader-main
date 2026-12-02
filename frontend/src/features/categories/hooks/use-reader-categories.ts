'use client';

// The one owner of a signed-in reader's categories in the browser. Create and rename wait for the server; recolor,
// reorder and delete show at once and roll back if it refuses. Delete offers Undo. Coming back to the tab refreshes the
// list, at most every 30 seconds and never over a write still in flight, since a list read before that write finished
// would bring old data back.

import {
    isReadableName,
    type CategoriesUndo,
    type CategoryColor,
    type CategoryIdsRequest,
    type CategoryListResponse,
    type CategoryResponse,
    type CategoryUndo,
    type CreateCategoryRequest,
    type DeleteCategoriesResponse,
    type RestoreCategoriesResponse,
    type UpdateCategoryRequest,
} from '@frontpage/shared';
import { useRouter } from 'next/navigation';
import { useEffect, useEffectEvent, useReducer, useRef } from 'react';
import type { ToastMessage } from '@/components/app-shell/toast-queue';
import { isFocusInToast, type ToastQueueApi } from '@/components/app-shell/use-toast-queue';
import { UNDO_WINDOW_MS } from '@/components/ui/toast';
import { apiRequest, type RequestFailure, type RequestResult } from '@/lib/api-request';
import { joinNames } from '@/lib/join-names';
import { categoryErrorMessage, isNameProblem } from '../category-errors';
import type { FormProblem } from '../components/category-form';
import type { CreateResult } from '../components/new-category';
import { fieldOrNone } from '../fields';
import { focusCategoryRow } from '../focus-category-row';
import { isNameTaken } from '../library';
import {
    initReaderCategories,
    movedOrder,
    READER_HOME,
    readerCategoriesReducer,
    readerCategoryHref,
    type CategoryMove,
    type ReaderCategory,
} from '../reader-categories';

type ReaderCategoriesOptions = {
    toasts: ToastQueueApi;
    // Feeds changed category on the server (a delete moved them to Uncategorized, or Undo moved them back).
    onFeedsMoved?: (categoryIds: string[]) => void;
};

// `undo` is null when too many feeds moved to list them; that category can't come back.
type DeletedCategory = { category: ReaderCategory; undo: CategoryUndo | null; feedsMoved: boolean };

type FailureOptions = {
    lead?: string;
    // Where Try again leaves focus, when not on the category's own row.
    focus?: string[];
};

type Method = Parameters<typeof apiRequest>[0];

const REFRESH_INTERVAL_MS = 30_000;

// The delete toast's story: deletes made while it shows (or waits behind an error) join it.
const DELETED_GROUP = 'categories-deleted';

// The most categories a toast names; past it, it counts them.
const MAX_NAMED = 3;

// What the server would answer for a taken name, caught first from the list in memory.
const NAME_TAKEN: FormProblem = { message: categoryErrorMessage({ status: 409, code: 'category_name_taken', retryable: false }), onField: true };

// The server refuses it too (hidden characters, or nothing visible); checking first keeps the name in the field.
const UNREADABLE_NAME: FormProblem = { message: categoryErrorMessage({ status: 400, code: 'bad_request', retryable: false }), onField: true };

function formProblem(failure: RequestFailure): FormProblem {
    return { message: categoryErrorMessage(failure), onField: isNameProblem(failure) };
}

export function useReaderCategories(initial: CategoryListResponse | null, { toasts, onFeedsMoved }: ReaderCategoriesOptions) {
    const router = useRouter();
    const [state, dispatch] = useReducer(readerCategoriesReducer, initial, initReaderCategories);
    // `generation` counts writes, so a refresh can tell that one started after it did.
    const sync = useRef({ pending: 0, generation: 0, lastRefresh: 0 });
    // The categories in the delete toast, while it shows or waits.
    const deletedRef = useRef<DeletedCategory[]>([]);
    // One reorder request at a time: a newer order made while one saves is sent when it answers.
    const reorderSync = useRef<{ isSaving: boolean; next: string[] | null }>({ isSaving: false, next: null });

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

    function signIn() {
        router.push(`/sign-in?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
    }

    async function send<T>(method: Method, path: string, body?: unknown): Promise<RequestResult<T>> {
        sync.current.pending += 1;
        sync.current.generation += 1;

        const result = await apiRequest<T>(method, `/api/categories${path}`, body);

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

        const { data, failure } = await apiRequest<CategoryListResponse>('GET', '/api/categories');

        if (failure?.status === 401)
            signIn();

        const isStillCurrent = sync.current.generation === generation && sync.current.pending === 0;

        if (data && isStillCurrent)
            dispatch({ type: 'loaded', list: data });
    }

    // A 401 has already sent the reader to sign in, so it shows nothing; a refusal that retrying can't fix has no retry.
    function showFailure(category: ReaderCategory, message: string, failure: RequestFailure, retry: () => void, options: FailureOptions = {}) {
        if (failure.status === 401)
            return;

        const { lead = 'Not saved.', focus = [readerCategoryHref(category.id), READER_HOME] } = options;

        function retryNow() {
            const shouldFocus = isFocusInToast();

            toasts.close();
            retry();

            if (shouldFocus)
                focusCategoryRow(...focus);
        }

        // With Try again on offer, a server hiccup needs no explanation; being offline, or a refusal, does.
        const reason = failure.retryable && !failure.offline ? '' : ` ${categoryErrorMessage(failure)}`;

        toasts.show({
            tone: 'error',
            lead,
            message: `${message}${reason}`,
            onRetry: failure.retryable ? retryNow : undefined,
            refocus: () => focusCategoryRow(readerCategoryHref(category.id), READER_HOME),
        });
    }

    async function create(name: string, color: CategoryColor | null): Promise<CreateResult> {
        if (!isReadableName(name.trim())) {
            toasts.clearError();

            return { error: UNREADABLE_NAME };
        }

        if (isNameTaken(state, name)) {
            toasts.clearError();

            return { error: NAME_TAKEN };
        }

        const { data, failure } = await send<CategoryResponse>('POST', '', { name, color } satisfies CreateCategoryRequest);

        if (failure) {
            toasts.clearError();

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
        if (!isReadableName(name.trim())) {
            toasts.clearError();

            return UNREADABLE_NAME;
        }

        if (isNameTaken(state, name, category.id)) {
            toasts.clearError();

            return NAME_TAKEN;
        }

        const { data, failure } = await send<CategoryResponse>('PATCH', `/${category.id}`, { name } satisfies UpdateCategoryRequest);

        if (failure) {
            if (failure.code === 'category_not_found')
                void refresh(true);

            toasts.clearError();

            return formProblem(failure);
        }

        dispatch({ type: 'renamed', id: category.id, name: data.category.name });

        return undefined;
    }

    // The response isn't applied: the color is already showing, and an older answer must not undo a newer pick.
    async function recolor(category: ReaderCategory, color: CategoryColor | null) {
        dispatch({ type: 'recolored', id: category.id, color });

        const { failure } = await send<CategoryResponse>('PATCH', `/${category.id}`, { color } satisfies UpdateCategoryRequest);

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

    // `among`: the categories a list shows (the sidebar leaves pinned ones out), so a move passes only those. Returns the
    // new order, or null when nothing moved.
    function move(category: ReaderCategory, to: CategoryMove | number, among?: ReadonlySet<string>) {
        const ids = state.categories.map((entry) => entry.id);
        const wanted = movedOrder(ids, category.id, to, among);

        if (wanted === ids)
            return null;

        void reorder(category, wanted, ids);

        return wanted;
    }

    async function reorder(category: ReaderCategory, ids: string[], previous: string[]) {
        dispatch({ type: 'reordered', ids });

        if (reorderSync.current.isSaving) {
            reorderSync.current.next = ids;

            return;
        }

        reorderSync.current.isSaving = true;

        const { failure } = await send('PUT', '/order', { ids } satisfies CategoryIdsRequest);

        reorderSync.current.isSaving = false;

        const { next } = reorderSync.current;

        reorderSync.current.next = null;

        // The newest order is what the reader wants now, whatever happened to this one.
        if (next) {
            void reorder(category, next, ids);

            return;
        }

        if (!failure)
            return;

        // Added or deleted in another tab: this list was out of date, so it is replaced.
        if (failure.code === 'categories_changed') {
            void refresh(true);
            showFailure(category, 'Your categories changed in another tab, so the list was reloaded. Try the move again.', { ...failure, retryable: false }, () => {});

            return;
        }

        dispatch({ type: 'reorderFailed', attempted: ids, previous });
        showFailure(category, `${category.name} is back where it was.`, failure, () => void reorder(category, ids, previous));
    }

    // One request deletes them all, or none; resolves to whether it did. The caller confirms first.
    async function remove(categories: ReaderCategory[]): Promise<boolean> {
        const ids = new Set(categories.map((category) => category.id));
        // Where Try again leaves focus if it deletes the rows after all: the row after them, as a confirmed delete does.
        const neighbor = state.categories.find((entry, index) => !ids.has(entry.id) && ids.has(state.categories[index - 1]?.id ?? ''));
        const focusAfterRetry = neighbor ? [readerCategoryHref(neighbor.id), READER_HOME] : [READER_HOME];
        const [first] = categories;

        if (!first)
            return false;

        for (const category of categories)
            dispatch({ type: 'removed', id: category.id });

        const { data, failure } = await send<DeleteCategoriesResponse>('POST', '/delete', { ids: [...ids] } satisfies CategoryIdsRequest);

        const names = joinNames(categories.map((category) => category.name));

        if (failure) {
            // Deleted elsewhere: the refresh shows what is left, which says more than an error. Of several, though, the
            // rest weren't deleted either (all or none), so the reader is told to try again.
            if (failure.code === 'category_not_found') {
                void refresh(true);

                if (categories.length > 1)
                    showFailure(first, `${names}. One was already deleted in another tab, so nothing changed. Try again.`, { ...failure, retryable: false }, () => {}, { lead: "Couldn't delete" });

                return false;
            }

            for (const category of categories)
                dispatch({ type: 'reinserted', category });

            showFailure(first, `${names}. ${categories.length > 1 ? "They're" : "It's"} back in the list.`, failure, () => void remove(categories), {
                lead: "Couldn't delete",
                focus: focusAfterRetry,
            });

            return false;
        }

        // `undo` is null only when too many feeds moved to list them, so feeds did move.
        const undoById = new Map(data.undo?.deleted.map((entry) => [entry.category.id, entry]));
        const deleted = categories.map((category) => {
            const undo = undoById.get(category.id) ?? null;

            return { category, undo, feedsMoved: data.undo === null || (undo?.feedIds.length ?? 0) > 0 };
        });
        const moved = deleted.filter((entry) => entry.feedsMoved);

        if (moved.length > 0) {
            dispatch({ type: 'feedsMoved', unread: moved.reduce((total, entry) => total + entry.category.unread, 0) });
            onFeedsMoved?.(moved.map((entry) => entry.category.id));
        }

        // Joins a delete toast still showing (or waiting behind an error), so a second delete doesn't take the first one's
        // Undo away. A new toast restarts the time to undo. Oldest first: restore relies on it to put back two categories
        // that ended up with the same position in order.
        deletedRef.current = [...(toasts.has(DELETED_GROUP) ? deletedRef.current : []), ...deleted];
        toasts.show(deleteToast(deletedRef.current));

        return true;
    }

    function deleteToast(deleted: DeletedCategory[]): Omit<ToastMessage, 'id'> {
        const restorable = deleted.flatMap(({ category, undo }) => (undo ? [{ category, undo }] : []));
        const feedsLine = deleted.some((entry) => entry.feedsMoved) ? ` ${deleted.length > 1 ? 'Their' : 'Its'} feeds are in Uncategorized.` : '';
        // Past a few names, a count reads faster than a list.
        const names = deleted.length > MAX_NAMED ? `${deleted.length} categories` : joinNames(deleted.map((entry) => entry.category.name));

        return {
            tone: 'done',
            icon: 'delete',
            lead: 'Deleted',
            message: `${names}.${feedsLine}`,
            onUndo: restorable.length > 0 ? () => void restore(restorable) : undefined,
            // The deleted rows are gone, so All items.
            refocus: () => focusCategoryRow(READER_HOME),
            group: DELETED_GROUP,
            expiresAt: Date.now() + UNDO_WINDOW_MS,
        };
    }

    // One request puts them all back, in their original order (one request per category could land in any order and
    // shuffle them). The refresh then corrects the counts, since only feeds still Uncategorized move back with them.
    async function restore(entries: { category: ReaderCategory; undo: CategoryUndo }[]) {
        const shouldFocus = isFocusInToast();

        // Only the delete toast goes: an Undo by shortcut from behind an error leaves the error on screen.
        toasts.withdraw(DELETED_GROUP);
        deletedRef.current = [];

        const result = await send<RestoreCategoriesResponse>('POST', '/restore', { deleted: entries.map((entry) => entry.undo) } satisfies CategoriesUndo);
        const back = new Map(result.data?.categories.map((category) => [category.id, category]));
        const refusals = new Map(result.data?.failed.map((refusal) => [refusal.id, refusal.code]));

        for (const entry of entries) {
            const category = back.get(entry.category.id);

            if (category)
                dispatch({ type: 'reinserted', category: { ...category, unread: entry.category.unread } });
        }

        void refresh(true);

        if (back.size > 0)
            onFeedsMoved?.([...back.keys()]);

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
        create,
        rename,
        recolor,
        move,
        remove,
        placePins: (placements: { id: string; pinPosition: number | null }[]) => dispatch({ type: 'pinsPlaced', placements }),
        reload: () => refresh(true),
    };
}
