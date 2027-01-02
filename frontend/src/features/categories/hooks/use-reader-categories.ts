'use client';

// A signed-in reader's categories, read from the query cache (which refreshes them; lib/query/client.ts). Create waits
// for the server; rename, recolor, reorder and delete show at once and roll back if it refuses. Delete offers Undo.

import type { Route } from 'next';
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
    type PageLayout,
    type RestoreCategoriesResponse,
    type UpdateCategoryRequest,
} from '@frontpage/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { UNDO_WINDOW_MS, type NewToast } from '@/components/feedback/toast-queue';
import { isFocusInToast, useFeedbackActions } from '@/components/feedback/feedback-store';
import type { RequestFailure } from '@/lib/api/browser';
import { inTurn } from '@/lib/in-turn';
import { createLastSaved } from '@/lib/last-saved';
import { joinNames, MAX_NAMED } from '@/lib/join-names';
import { reloadList } from '@/lib/query/client';
import { CATEGORIES_KEY, CATEGORIES_ONLY } from '@/lib/query/keys';
import { useListWrite, writeKey } from '@/lib/hooks/use-list-write';
import { readerCategoryHref } from '@/lib/routes';
import { categoriesQuery } from '../categories-query';
import { categoryErrorMessage, isNameProblem } from '../category-errors';
import { fieldOrNone } from '../fields';
import {
    isNameTaken,
    movedOrder,
    readerCategoriesReducer,
    type CategoryFocus,
    type CategoryMove,
    type CreateResult,
    type FormProblem,
    type ReaderCategoriesAction,
    type ReaderCategoriesState,
    type ReaderCategory,
} from '../reader-categories';

interface ReaderCategoriesOptions {
    // Feeds changed category on the server (a delete moved them to Uncategorized, or Undo moved them back).
    onFeedsMoved?: (categoryIds: string[]) => void;
}

// `undo` is null when too many feeds moved to list them; that category can't come back.
// `onRestored` is told the page's href when Undo brings it back (the shell routes the reader to it).
interface DeletedCategory { category: ReaderCategory; undo: CategoryUndo | null; feedsMoved: boolean; onRestored?: (href: Route) => void }

interface FailureOptions extends Pick<NewToast, 'name' | 'message'> {
    // Why, when the failure's own code doesn't say it.
    reason?: string;
    // Where Try again leaves focus, when not on the category's own row.
    focusAfterRetry?: () => void;
}

// The delete toast's story: deletes made while it shows (or waits behind an error) join it.
const DELETED_GROUP = 'categories-deleted';

// What the server would answer for a taken name, caught first from the list in memory.
const NAME_TAKEN: FormProblem = { message: categoryErrorMessage({ status: 409, code: 'category_name_taken', retryable: false }), onField: true };

// The server refuses it too (hidden characters, or nothing visible); checking first keeps the name in the field.
const UNREADABLE_NAME: FormProblem = { message: categoryErrorMessage({ status: 400, code: 'bad_request', retryable: false }), onField: true };

// Until the list is read: the server couldn't, so the browser is asking (loading), or that failed too (error).
const LOADING: ReaderCategoriesState = { status: 'loading', categories: [], uncategorized: null, feeds: [], unreadTotal: 0, itemTotal: 0 };

const LOAD_FAILED: ReaderCategoriesState = { ...LOADING, status: 'error' };

// The reorders' own count among the writes, so a new order waits while one saves.
const ORDER_WRITES = { mutationKey: writeKey([CATEGORIES_KEY], 'order') };

function formProblem(failure: RequestFailure): FormProblem {
    return { message: categoryErrorMessage(failure), onField: isNameProblem(failure) };
}

export function useReaderCategories({ onFeedsMoved }: ReaderCategoriesOptions = {}) {
    const toasts = useFeedbackActions();
    const client = useQueryClient();
    const { data, errorUpdatedAt } = useQuery({ ...categoriesQuery, select: asReady });
    // Still failed while Try Again reads it, so the error on screen stays put instead of flashing the skeleton.
    const state = data ?? (errorUpdatedAt > 0 ? LOAD_FAILED : LOADING);
    const write = useListWrite(CATEGORIES_ONLY);
    const writeOrder = useListWrite(CATEGORIES_ONLY, 'order');
    const [savedNames] = useState(() => createLastSaved<string>());
    const [savedColors] = useState(() => createLastSaved<CategoryColor | null>());

    // A change shows at once, in every view of the list.
    function dispatch(action: ReaderCategoriesAction) {
        client.setQueryData(categoriesQuery.queryKey, (list) => list && readerCategoriesReducer(list, action));
    }

    function send<T = void>(method: 'POST' | 'PATCH', path: string, body: unknown) {
        return write<T>(method, `/api/categories${path}`, body);
    }

    function refresh() {
        return reloadList(client, CATEGORIES_KEY);
    }

    function showLayout(id: string, layout: PageLayout | null) {
        dispatch({ type: 'layoutSet', id, layout });
    }

    // Shows the layout at once, then saves it; resolves to why the server refused it (null: saved). The caller reverts.
    async function setLayout(id: string, layout: PageLayout | null) {
        showLayout(id, layout);

        const { failure } = await send('PATCH', `/${id}`, { layout } satisfies UpdateCategoryRequest);

        return failure;
    }

    // The actions, with focus landing on the rows of the screen that acts (the sidebar, or Settings): one list, any screen.
    function withFocus(focus: CategoryFocus) {
        // A 401 has already sent the reader to sign in, so it shows nothing; a refusal that retrying can't fix has no retry.
        function showFailure(category: ReaderCategory, lead: string, failure: RequestFailure, retry: () => void, options: FailureOptions = {}) {
            const focusAfterRetry = options.focusAfterRetry ?? (() => focus.categories([category.id]));

            toasts.fail(failure, {
                lead,
                name: options.name,
                message: options.message,
                reason: options.reason ?? categoryErrorMessage(failure),
                retry,
                afterRetry: focusAfterRetry,
                refocus: () => focus.categories([category.id]),
            });
        }

        // Why a name can't be saved, known without asking the server; the field keeps it with the reason.
        function checkName(name: string, exceptId?: string): FormProblem | undefined {
            if (!isReadableName(name.trim()))
                return UNREADABLE_NAME;

            if (isNameTaken(state, name, exceptId))
                return NAME_TAKEN;

            return undefined;
        }

        async function create(name: string, color: CategoryColor | null): Promise<CreateResult> {
            const problem = checkName(name);

            if (problem) {
                toasts.clearError();

                return { error: problem };
            }

            const { data, failure } = await send<CategoryResponse>('POST', '', { name, color } satisfies CreateCategoryRequest);

            if (failure) {
                toasts.clearError();

                return { error: formProblem(failure) };
            }

            dispatch({ type: 'created', category: data.category });

            // The list never loaded, so the new category is all the panel knows; fetch the rest.
            if (state.status !== 'ready')
                void refresh();

            return { href: readerCategoryHref(data.category.slug), id: data.category.id };
        }

        // Shows the new name at once (call checkName first). Resolves to why the server refused it, with the old name back by
        // then, or nothing when it was saved.
        async function rename(category: ReaderCategory, name: string): Promise<FormProblem | undefined> {
            savedNames.begin(category.id, category.name);
            dispatch({ type: 'renamed', id: category.id, name });

            // One rename of a category at a time: the answers then come back in the order the server saved them, so the
            // last slug applied is the newest.
            const { data, failure } = await inTurn(`category:${category.id}`, () =>
                send<CategoryResponse>('PATCH', `/${category.id}`, { name } satisfies UpdateCategoryRequest),
            );

            if (failure) {
                const savedName = savedNames.refused(category.id);

                dispatch({ type: 'renameSettled', id: category.id, attempted: name, name: savedName });

                // The session ended: the reader is on their way to sign in, so there is nothing to reopen.
                if (failure.status === 401)
                    return undefined;

                if (failure.code === 'category_not_found')
                    void refresh();

                toasts.clearError();

                // A newer rename has taken this one's place: it is the one the reader is waiting on, so this refusal is moot.
                const showing = client.getQueryData(categoriesQuery.queryKey)?.categories.find((entry) => entry.id === category.id);
                const isBack = showing?.name === savedName;

                return isBack ? formProblem(failure) : undefined;
            }

            savedNames.saved(category.id, data.category.name);
            dispatch({ type: 'renameSettled', id: category.id, attempted: name, name: data.category.name, slug: data.category.slug });

            return undefined;
        }

        // The response isn't applied: the color is already showing. In its turn, as a rename, so the last one picked is the one saved.
        const recolor = async (category: ReaderCategory, color: CategoryColor | null) => {
            savedColors.begin(category.id, category.color);
            dispatch({ type: 'recolored', id: category.id, color });

            const { failure } = await inTurn(`category:${category.id}`, () =>
                send<CategoryResponse>('PATCH', `/${category.id}`, { color } satisfies UpdateCategoryRequest),
            );

            if (!failure)
                return savedColors.saved(category.id, color);

            const savedColor = savedColors.refused(category.id);

            // Deleted elsewhere: the refresh drops it, which says more than an error.
            if (failure.code === 'category_not_found') {
                void refresh();

                return;
            }

            dispatch({ type: 'recolorFailed', id: category.id, attempted: color, previous: savedColor });

            const kept = savedColor ? `is still ${fieldOrNone(savedColor).name}` : 'still has no color';
            const missed = color ? `, not ${fieldOrNone(color).name}` : '';

            showFailure(category, 'Couldn’t change the color', failure, () => void recolor({ ...category, color: savedColor }, color), { message: `${category.name} ${kept}${missed}.` });
        };

        // One order request at a time. A move made while one saves only shows; when that one answers, the order showing then
        // is sent if it differs, since it is what the reader wants now, whatever happened to the one before.
        const reorder = async (category: ReaderCategory, ids: string[], previous: string[]) => {
            dispatch({ type: 'reordered', ids });

            if (client.isMutating(ORDER_WRITES) > 0)
                return;

            const { failure } = await writeOrder('PUT', '/api/categories/order', { ids } satisfies CategoryIdsRequest);
            const showing = client.getQueryData(categoriesQuery.queryKey)?.categories.map((entry) => entry.id);
            // The same categories in another order: a move made meanwhile. A create or delete meanwhile isn't a move.
            const isNewerOrder =
                showing !== undefined && showing.length === ids.length && showing.join() !== ids.join() && ids.every((id) => showing.includes(id));

            if (showing && isNewerOrder) {
                // Should that one be refused too, the order goes back to the one last saved.
                void reorder(category, showing, failure ? previous : ids);

                return;
            }

            if (!failure)
                return;

            // Added or deleted in another tab: this list was out of date, so it is replaced.
            if (failure.code === 'categories_changed') {
                void refresh();
                showFailure(category, 'Couldn’t move', { ...failure, retryable: false }, () => {}, {
                    name: category.name,
                    reason: 'Your categories changed in another tab. We’ve reloaded them, so try the move again.',
                });

                return;
            }

            dispatch({ type: 'reorderFailed', attempted: ids, previous });
            showFailure(category, 'Couldn’t move', failure, () => void reorder(category, ids, previous), { name: category.name });
        };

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

        // One request puts them all back, in their original order (one request per category could land in any order and
        // shuffle them). The refresh then corrects the counts, since only feeds still Uncategorized move back with them.
        const restore = async (entries: (Pick<DeletedCategory, 'category' | 'onRestored'> & { undo: CategoryUndo })[]) => {
            const shouldFocus = isFocusInToast();

            // Only the delete toast goes: an Undo by shortcut from behind an error leaves the error on screen.
            toasts.withdraw(DELETED_GROUP);

            const result = await send<RestoreCategoriesResponse>('POST', '/restore', { deleted: entries.map((entry) => entry.undo) } satisfies CategoriesUndo);
            const back = new Map(result.data?.categories.map((category) => [category.id, category]));
            const refusals = new Map(result.data?.failed.map((refusal) => [refusal.id, refusal.code]));

            for (const entry of entries) {
                const category = back.get(entry.category.id);

                if (category) {
                    dispatch({ type: 'reinserted', category: { ...category, unread: entry.category.unread } });
                    entry.onRestored?.(readerCategoryHref(category.slug));
                }
            }

            void refresh();

            if (back.size > 0)
                onFeedsMoved?.([...back.keys()]);

            // Either the request failed as a whole (offline, server error), or the server named the ones it couldn't put back.
            const failed = result.failure ? entries : entries.filter((entry) => refusals.has(entry.category.id));
            const [firstFailed] = failed;

            if (firstFailed) {
                const failure: RequestFailure = result.failure ?? { status: 409, code: refusals.get(firstFailed.category.id), retryable: false };
                const names = joinNames(failed.map((entry) => entry.category.name));

                showFailure(firstFailed.category, 'Couldn’t restore', failure, () => void restore(failed), { name: names });

                return;
            }

            if (shouldFocus)
                focus.categories(entries.map((entry) => entry.category.id));
        };

        function deleteToast(deleted: DeletedCategory[]): NewToast {
            const restorable = deleted.flatMap(({ category, undo, onRestored }) => (undo ? [{ category, undo, onRestored }] : []));
            const feedsLine = deleted.some((entry) => entry.feedsMoved) ? `${deleted.length > 1 ? 'Their' : 'Its'} feeds are in Uncategorized.` : undefined;
            // Past a few names, a count reads faster than a list.
            const names = deleted.length > MAX_NAMED ? `${deleted.length} categories` : joinNames(deleted.map((entry) => entry.category.name));

            return {
                tone: 'done',
                icon: 'delete',
                lead: 'Deleted',
                name: names,
                message: feedsLine,
                onUndo: restorable.length > 0 ? () => void restore(restorable) : undefined,
                // The deleted rows are gone, so All Items.
                refocus: focus.home,
                group: DELETED_GROUP,
                windowMs: UNDO_WINDOW_MS,
            };
        }

        // One request deletes them all, or none; resolves to whether it did. The caller confirms first.
        const remove = async (categories: ReaderCategory[], onRestored?: (href: Route) => void): Promise<boolean> => {
            const ids = new Set(categories.map((category) => category.id));
            // Where Try again leaves focus if it deletes the rows after all: the row after them, as a confirmed delete does.
            const neighbor = state.categories.find((entry, index) => !ids.has(entry.id) && ids.has(state.categories[index - 1]?.id ?? ''));
            const focusAfterRetry = neighbor ? () => focus.categories([neighbor.id]) : focus.home;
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
                    void refresh();

                    if (categories.length > 1)
                        showFailure(first, 'Couldn’t delete', { ...failure, retryable: false }, () => {}, {
                            name: names,
                            reason: 'One was already deleted in another tab, so nothing changed. Try again.',
                        });

                    return false;
                }

                for (const category of categories)
                    dispatch({ type: 'reinserted', category });

                showFailure(first, 'Couldn’t delete', failure, () => void remove(categories, onRestored), {
                    name: names,
                    focusAfterRetry,
                });

                return false;
            }

            // `undo` is null only when too many feeds moved to list them, so feeds did move.
            const undoById = new Map(data.undo?.deleted.map((entry) => [entry.category.id, entry]));
            const deleted = categories.map((category) => {
                const undo = undoById.get(category.id) ?? null;

                return { category, undo, onRestored, feedsMoved: data.undo === null || (undo?.feedIds.length ?? 0) > 0 };
            });
            const moved = deleted.filter((entry) => entry.feedsMoved);

            if (moved.length > 0) {
                dispatch({ type: 'feedsMoved', unread: moved.reduce((total, entry) => total + entry.category.unread, 0) });
                onFeedsMoved?.(moved.map((entry) => entry.category.id));
            }

            // Joins a delete toast still showing (or waiting behind an error), so a second delete doesn't take the first one's
            // Undo away. A new toast restarts the time to undo. Oldest first: restore relies on it to put back two categories
            // that ended up with the same position in order.
            const joined = [...toasts.groupItems<DeletedCategory>(DELETED_GROUP), ...deleted];

            toasts.setGroupItems(DELETED_GROUP, joined);
            toasts.show(deleteToast(joined));

            return true;
        };

        return { checkName, create, rename, recolor, move, remove };
    }

    return {
        state,
        withFocus,
        placePins: (placements: { id: string; pinPosition: number | null }[]) => dispatch({ type: 'pinsPlaced', placements }),
        shiftUnread: (shifts: { feedId: string; categoryId: string | null; by: number }[]) => dispatch({ type: 'unreadShifted', shifts }),
        countUnread: (feeds: { feedId: string; categoryId: string | null; unread: number }[]) => dispatch({ type: 'unreadCounted', feeds }),
        reload: () => refresh(),
        showLayout,
        setLayout,
    };
}

// The cached list as the shell reads it. A function of its own, so the cache keeps its result while the list is unchanged.
function asReady(list: CategoryListResponse): ReaderCategoriesState {
    return { ...list, status: 'ready' };
}
