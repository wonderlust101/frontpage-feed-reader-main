// A signed-in reader's categories in the browser: how each change the reader makes lands in the cached server list. Each
// action touches one category, so a rollback never overwrites another edit made in the meantime.

import { UNCATEGORIZED, type Category, type CategoryColor, type CategoryListResponse, type PageLayout } from '@frontpage/shared';
import type { ShellCategory } from '@/components/app-shell/nav-entries';
import { readerCategoryHref } from '@/lib/routes';
import { BRAND_FIELD, FIELDS, fieldOrNone, NO_FIELD, type FieldId } from './fields';

export interface ReaderCategory extends Category { unread: number }

// The list as the shell reads it. `loading` is a list the server couldn't read, now asked for from the browser; `error`
// means that failed too, and the panel offers a retry. `itemTotal` counts articles read or not; nothing
// here reads it, so the writes leave it alone. `feeds` holds each followed feed's unread count, for the feed rows
// the sidebar draws (a pinned feed).
export interface ReaderCategoriesState extends CategoryListResponse {
    status: 'loading' | 'ready' | 'error';
}

export type ReaderCategoriesAction =
    | { type: 'created'; category: Category }
    | { type: 'renamed'; id: string; name: string }
    // A rename's answer: `name` (the old one on a refusal, the server's on success), unless a newer rename has taken the
    // attempted name's place; and once saved, the server's `slug` even then, as the server has it now.
    | { type: 'renameSettled'; id: string; attempted: string; name: string; slug?: string }
    | { type: 'recolored'; id: string; color: CategoryColor | null }
    | { type: 'recolorFailed'; id: string; attempted: CategoryColor | null; previous: CategoryColor | null }
    | { type: 'layoutSet'; id: string; layout: PageLayout | null }
    | { type: 'removed'; id: string }
    | { type: 'reinserted'; category: ReaderCategory }
    | { type: 'feedsMoved'; unread: number }
    | { type: 'reordered'; ids: string[] }
    | { type: 'reorderFailed'; attempted: string[]; previous: string[] }
    | { type: 'pinsPlaced'; placements: { id: string; pinPosition: number | null }[] }
    // Read marks moved feeds' unread counts: by a guess before the server answers (`by`), then by its count (`unread`).
    | { type: 'unreadShifted'; shifts: { feedId: string; categoryId: string | null; by: number }[] }
    | { type: 'unreadCounted'; feeds: { feedId: string; categoryId: string | null; unread: number }[] };

// Why a name wasn't saved. `onField` when it is the name's fault (empty, taken, too long): the field turns red and
// invalid. Otherwise (the server, the connection) the field is left alone and the reason shows as a line in the form.
export interface FormProblem { message: string; onField: boolean }

export type CreateResult = { error: FormProblem } | { href: string; id: string };

// What has been typed and picked so far, held by the caller so the panel's and the drawer's copies of the form agree.
export interface CreateDraft { name: string; pickedField: FieldId | null }

export const EMPTY_DRAFT: CreateDraft = { name: '', pickedField: null };

// Where focus goes after a category change, on the screen that made it (the sidebar and Settings draw different rows):
// `categories` focuses the first of those rows on screen; `home` is for when they're gone: All items, or Settings' heading.
export interface CategoryFocus {
    categories: (ids: string[]) => void;
    home: () => void;
}

// Where a Reorder › item moves a category.
export type CategoryMove = 'up' | 'down' | 'top' | 'bottom';

// The built-in entry for feeds without a category; it isn't a category the reader made.
export const UNCATEGORIZED_NAME = 'Uncategorized';

export function readerCategoriesReducer(state: CategoryListResponse, action: ReaderCategoriesAction): CategoryListResponse {
    switch (action.type) {
        case 'created':
            // A new category has no feeds yet, so nothing is unread.
            return { ...state, categories: [...state.categories, { ...action.category, unread: 0 }] };
        case 'renamed':
            return updateCategory(state, action.id, { name: action.name });
        case 'renameSettled': {
            const isStillAttempted = state.categories.some((category) => category.id === action.id && category.name === action.attempted);

            const slug = action.slug === undefined ? {} : { slug: action.slug };

            // shortcut: two saved renames answering out of order leave the older slug until the categories are read again;
            // queue renames per category if that is ever seen.
            if (isStillAttempted)
                return updateCategory(state, action.id, { name: action.name, ...slug });

            return action.slug === undefined ? state : updateCategory(state, action.id, slug);
        }
        case 'recolored':
            return updateCategory(state, action.id, { color: action.color });
        case 'recolorFailed': {
            // Only undo our own attempt: a newer pick made while this one was saving stays.
            const isStillAttempted = state.categories.some((category) => category.id === action.id && category.color === action.attempted);

            return isStillAttempted ? updateCategory(state, action.id, { color: action.previous }) : state;
        }
        case 'layoutSet':
            return updateCategory(state, action.id, { layout: action.layout });
        case 'removed':
            return { ...state, categories: state.categories.filter((category) => category.id !== action.id) };
        case 'reinserted': {
            const others = state.categories.filter((category) => category.id !== action.category.id);

            return { ...state, categories: [...others, action.category].sort(byPosition) };
        }
        case 'feedsMoved':
            return { ...state, uncategorized: { unread: (state.uncategorized?.unread ?? 0) + action.unread } };
        case 'reordered':
            return { ...state, categories: inOrder(state.categories, action.ids) };
        case 'reorderFailed': {
            // Only undo our own attempt: a newer order made while this one was saving stays.
            const isStillAttempted = state.categories.map((category) => category.id).join() === action.attempted.join();

            return isStillAttempted ? { ...state, categories: inOrder(state.categories, action.previous) } : state;
        }
        case 'unreadShifted':
            return action.shifts.reduce(shiftUnread, state);
        case 'unreadCounted':
            return action.feeds.reduce((list, feed) => {
                const shown = list.feeds.find((entry) => entry.feedId === feed.feedId);

                return shown ? shiftUnread(list, { feedId: feed.feedId, categoryId: feed.categoryId, by: feed.unread - shown.unread }) : list;
            }, state);
        case 'pinsPlaced': {
            const positions = new Map(action.placements.map((placement) => [placement.id, placement.pinPosition]));

            return {
                ...state,
                categories: state.categories.map((category) =>
                    positions.has(category.id) ? { ...category, pinPosition: positions.get(category.id) ?? null } : category,
                ),
            };
        }
    }
}

// Moves one followed feed's unread count, and its category's (or Uncategorized's) and the total with it; never below 0.
function shiftUnread(state: CategoryListResponse, shift: { feedId: string; categoryId: string | null; by: number }): CategoryListResponse {
    if (shift.by === 0 || !state.feeds.some((feed) => feed.feedId === shift.feedId))
        return state;

    const moved = (count: number) => Math.max(0, count + shift.by);

    return {
        ...state,
        feeds: state.feeds.map((feed) => (feed.feedId === shift.feedId ? { ...feed, unread: moved(feed.unread) } : feed)),
        categories: state.categories.map((category) => (category.id === shift.categoryId ? { ...category, unread: moved(category.unread) } : category)),
        uncategorized: shift.categoryId === null && state.uncategorized ? { unread: moved(state.uncategorized.unread) } : state.uncategorized,
        unreadTotal: moved(state.unreadTotal),
    };
}

// The ids in their new order after moving `id`; unchanged when it is already at that end. A number is the place it is
// dropped at (a drag), counted among the ids moved. With `among`, it moves only among those ids (the categories a list
// shows), and the others keep their places.
export function movedOrder(ids: string[], id: string, move: CategoryMove | number, among?: ReadonlySet<string>): string[] {
    const members = among ? ids.filter((other) => among.has(other)) : ids;
    const from = members.indexOf(id);
    const to = typeof move === 'number' ? move : { up: from - 1, down: from + 1, top: 0, bottom: members.length - 1 }[move];

    if (from < 0 || to < 0 || to >= members.length || to === from)
        return ids;

    const others = members.filter((other) => other !== id);
    const moved = [...others.slice(0, to), id, ...others.slice(to)];
    let next = 0;

    return among ? ids.map((other) => (among.has(other) ? (moved[next++] ?? other) : other)) : moved;
}

// Uncategorized comes first, as a built-in entry with an icon; then the reader's categories in their order.
export function readerShellCategories(state: Pick<CategoryListResponse, 'categories' | 'uncategorized'>): ShellCategory[] {
    const entries: ShellCategory[] = state.categories.map((category) => ({
        id: category.id,
        href: readerCategoryHref(category.slug),
        name: category.name,
        color: fieldOrNone(category.color).color,
        count: category.unread,
    }));

    if (!state.uncategorized)
        return entries;

    const uncategorized = {
        id: UNCATEGORIZED,
        href: readerCategoryHref(UNCATEGORIZED),
        name: UNCATEGORIZED_NAME,
        color: NO_FIELD.color,
        count: state.uncategorized.unread,
        icon: 'empty-inbox',
    } satisfies ShellCategory;

    return [uncategorized, ...entries];
}

// The server's rule: names are unique per reader, ignoring case and outer spaces. `exceptId` skips the category being
// renamed. Any list of categories will do, the signed-in reader's included.
export function isNameTaken(library: { categories: { id: string; name: string }[] }, name: string, exceptId?: string): boolean {
    const wanted = name.trim().toLowerCase();

    return library.categories.some((category) => category.id !== exceptId && category.name.toLowerCase() === wanted);
}

// The color a new category starts on, from the categories' colors: the one fewest use, earliest in the palette on a
// tie. Lemon is left out, since it marks All items; it and No color stay one tap away in the picker.
const SUGGESTED_FIELDS = FIELDS.filter((field) => field !== BRAND_FIELD);

export function leastUsedField(colors: (FieldId | null)[]): FieldId {
    const uses = (id: FieldId) => colors.filter((color) => color === id).length;

    return SUGGESTED_FIELDS.reduce((best, field) => (uses(field.id) < uses(best.id) ? field : best)).id;
}

function updateCategory(state: CategoryListResponse, id: string, change: Partial<Category>): CategoryListResponse {
    return { ...state, categories: state.categories.map((category) => (category.id === id ? { ...category, ...change } : category)) };
}

// Positions follow the order of `ids`, as the server numbers them after a reorder; ids not listed keep theirs.
function inOrder(categories: ReaderCategory[], ids: string[]): ReaderCategory[] {
    const position = new Map(ids.map((id, index) => [id, index]));

    return categories.map((category) => ({ ...category, position: position.get(category.id) ?? category.position })).sort(byPosition);
}

// The server's order: position, then id.
function byPosition(a: ReaderCategory, b: ReaderCategory): number {
    return a.position - b.position || a.id.localeCompare(b.id);
}
