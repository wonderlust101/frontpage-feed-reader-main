'use client';

// The one owner of a signed-in reader's categories in the browser. Create and rename wait for the server; recolor and
// delete show at once and roll back if it refuses. Rename and delete offer Undo. Coming back to the tab refreshes the list, at most every 30 seconds
// and never over a write still in flight, since a list read before that write finished would bring old data back.

import type { CategoryColor, CategoryListResponse, CategoryResponse, CategoryUndo, DeleteCategoryResponse } from '@frontpage/shared';
import { useRouter } from 'next/navigation';
import { useEffect, useEffectEvent, useReducer, useRef, useState } from 'react';
import type { IconName } from '@/components/ui/icon';
import { categoryRequest, type RequestFailure, type RequestResult } from '../categories-client';
import { categoryErrorMessage } from '../category-errors';
import type { CreateResult } from '../components/create-category-card';
import type { RenameProblem } from '../components/category-row-menu';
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
const NAME_TAKEN = categoryErrorMessage({ status: 409, code: 'category_name_taken', retryable: false });

export function useReaderCategories(initial: CategoryListResponse | null) {
    const router = useRouter();
    const [state, dispatch] = useReducer(readerCategoriesReducer, initial, initReaderCategories);
    const [toast, setToast] = useState<CategoryToast | null>(null);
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

    function showToast(next: Omit<CategoryToast, 'id'>) {
        sync.current.toastId += 1;
        setToast({ ...next, id: sync.current.toastId });
    }

    // A 401 has already sent the reader to sign in, so it shows nothing; a refusal that retrying can't fix has no retry.
    function showFailure(category: ReaderCategory, message: string, failure: RequestFailure, retry: () => void, options: FailureOptions = {}) {
        if (failure.status === 401)
            return;

        const { lead = 'Not saved.', focus = [readerCategoryHref(category.id), READER_HOME] } = options;

        function retryNow() {
            const shouldFocus = isFocusInToast();

            setToast(null);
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

        setToast(null);
    }

    // A rename that failed after its menu closed, where its inline error can't be seen. Try again sends the same name.
    function showRenameError(category: ReaderCategory, problem: RenameProblem, name: string) {
        const focusAfter = [readerCategoryHref(category.id), READER_HOME];

        async function retryNow() {
            const shouldFocus = isFocusInToast();

            setToast(null);

            if (shouldFocus)
                focusCategoryRow(...focusAfter);

            const nextProblem = await rename(category, name);

            if (nextProblem)
                showRenameError(category, nextProblem, name);
        }

        showToast({
            tone: 'error',
            lead: 'Not saved.',
            message: `${category.name} kept its name. ${problem.message}`,
            onRetry: problem.canRetry ? () => void retryNow() : undefined,
            focusAfter,
        });
    }

    // An inline error is now the news, so an earlier error toast would only compete with it.
    function clearErrorToast() {
        setToast((current) => (current?.tone === 'error' ? null : current));
    }

    async function create(name: string, color: CategoryColor | null): Promise<CreateResult> {
        if (isNameTaken(state, name)) {
            clearErrorToast();

            return { error: NAME_TAKEN };
        }

        const { data, failure } = await send<CategoryResponse>('POST', '', { name, color });

        if (failure) {
            clearErrorToast();

            return { error: categoryErrorMessage(failure) };
        }

        dispatch({ type: 'created', category: data.category });

        // The list never loaded, so the new category is all the panel knows; fetch the rest.
        if (state.status === 'error')
            void refresh(true);

        return { href: readerCategoryHref(data.category.id) };
    }

    // Resolves to why the name wasn't saved, or nothing when it was. Leaving the card saves too, so the toast's Undo is
    // the way back from a name typed by mistake.
    async function rename(category: ReaderCategory, name: string): Promise<RenameProblem | undefined> {
        if (isNameTaken(state, name, category.id)) {
            clearErrorToast();

            return { message: NAME_TAKEN, canRetry: false };
        }

        const failure = await saveName(category, name);

        if (failure) {
            clearErrorToast();

            return { message: categoryErrorMessage(failure), canRetry: failure.retryable };
        }

        showToast({
            tone: 'done',
            icon: 'edit',
            lead: 'Renamed',
            message: `${category.name} to ${name.trim()}.`,
            onUndo: () => void undoRename(category, name.trim()),
            focusAfter: [readerCategoryHref(category.id), READER_HOME],
        });

        return undefined;
    }

    async function undoRename(category: ReaderCategory, renamedTo: string) {
        const shouldFocus = isFocusInToast();

        setToast(null);

        const failure = await saveName(category, category.name);

        if (failure) {
            const renamed = { ...category, name: renamedTo };

            showFailure(renamed, `${renamedTo} kept its new name.`, failure, () => void undoRename(category, renamedTo));

            return;
        }

        if (shouldFocus)
            focusCategoryRow(readerCategoryHref(category.id));
    }

    async function saveName(category: ReaderCategory, name: string): Promise<RequestFailure | null> {
        const { data, failure } = await send<CategoryResponse>('PATCH', `/${category.id}`, { name });

        if (failure) {
            if (failure.code === 'category_not_found')
                void refresh(true);

            return failure;
        }

        dispatch({ type: 'renamed', id: category.id, name: data.category.name });

        return null;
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

        showFailure(category, `${category.name} ${kept}.`, failure, () => void recolor(category, color));
    }

    async function remove(category: ReaderCategory) {
        // Where Try again leaves focus if it deletes the row after all: its neighbor, as a delete from the card does.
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

        // Joins a delete toast still showing, so a second delete doesn't take the first one's Undo away. A new id restarts
        // the time to undo.
        sync.current.toastId += 1;

        const id = sync.current.toastId;
        const entry: DeletedCategory = { category, undo, feedsMoved };

        setToast((current) => deleteToast([...(current?.deleted ?? []), entry], id));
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
        };
    }

    // The categories come back at once; the refresh then corrects the counts, since only feeds still Uncategorized move
    // back with them.
    async function restore(entries: { category: ReaderCategory; undo: CategoryUndo }[]) {
        const shouldFocus = isFocusInToast();

        setToast(null);

        const results = await Promise.all(entries.map(async (entry) => ({ entry, result: await send<CategoryResponse>('POST', '/restore', entry.undo) })));
        const failed: typeof entries = [];
        let firstFailure: RequestFailure | null = null;

        for (const { entry, result } of results) {
            if (result.failure) {
                failed.push(entry);
                firstFailure ??= result.failure;
            } else {
                dispatch({ type: 'reinserted', category: { ...result.data.category, unread: entry.category.unread } });
            }
        }

        void refresh(true);

        const [firstFailed] = failed;

        if (firstFailed && firstFailure) {
            const names = joinNames(failed.map((entry) => entry.category.name));

            showFailure(firstFailed.category, `${names} couldn't come back.`, firstFailure, () => void restore(failed));

            return;
        }

        if (shouldFocus)
            focusCategoryRow(...entries.map((entry) => readerCategoryHref(entry.category.id)));
    }

    return {
        state,
        toast,
        dismissToast,
        showRenameError,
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
