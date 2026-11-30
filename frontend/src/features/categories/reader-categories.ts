// A signed-in reader's categories in the browser: the server's list, then every change the reader makes. Each action
// touches one category, so a rollback never overwrites another edit made in the meantime.

import { UNCATEGORIZED, type Category, type CategoryColor, type CategoryListResponse } from '@frontpage/shared';
import type { ShellCategory } from '@/components/app-shell/nav-entries';
import { BRAND_FIELD, FIELDS, fieldOrNone, NO_FIELD, type FieldId } from './fields';

export type ReaderCategory = Category & { unread: number };

// `error` means the first load failed; the panel then offers a retry. `itemTotal` (read or not) only tells "caught up"
// apart from "nothing yet", so the writes here leave it alone.
export type ReaderCategoriesState = {
    status: 'ready' | 'error';
    categories: ReaderCategory[];
    uncategorized: { unread: number } | null;
    itemTotal: number;
};

export type ReaderCategoriesAction =
    | { type: 'loaded'; list: CategoryListResponse }
    | { type: 'created'; category: Category }
    | { type: 'renamed'; id: string; name: string }
    | { type: 'recolored'; id: string; color: CategoryColor | null }
    | { type: 'recolorFailed'; id: string; attempted: CategoryColor | null; previous: CategoryColor | null }
    | { type: 'removed'; id: string }
    | { type: 'reinserted'; category: ReaderCategory }
    | { type: 'feedsMoved'; unread: number };

// The reader's home (All items) and the root of their category pages.
export const READER_HOME = '/user';

const CATEGORY_PAGE = `${READER_HOME}/c`;

// The built-in entry for feeds without a category; it isn't a category the reader made.
export const UNCATEGORIZED_NAME = 'Uncategorized';

export function initReaderCategories(list: CategoryListResponse | null): ReaderCategoriesState {
    if (!list)
        return { status: 'error', categories: [], uncategorized: null, itemTotal: 0 };

    return { status: 'ready', categories: list.categories, uncategorized: list.uncategorized, itemTotal: list.itemTotal };
}

export function readerCategoriesReducer(state: ReaderCategoriesState, action: ReaderCategoriesAction): ReaderCategoriesState {
    switch (action.type) {
        case 'loaded':
            return initReaderCategories(action.list);
        case 'created':
            // A new category has no feeds yet, so nothing is unread.
            return { ...state, categories: [...state.categories, { ...action.category, unread: 0 }] };
        case 'renamed':
            return updateCategory(state, action.id, { name: action.name });
        case 'recolored':
            return updateCategory(state, action.id, { color: action.color });
        case 'recolorFailed': {
            // Only undo our own attempt: a newer pick made while this one was saving stays.
            const isStillAttempted = state.categories.some((category) => category.id === action.id && category.color === action.attempted);

            return isStillAttempted ? updateCategory(state, action.id, { color: action.previous }) : state;
        }
        case 'removed':
            return { ...state, categories: state.categories.filter((category) => category.id !== action.id) };
        case 'reinserted': {
            const others = state.categories.filter((category) => category.id !== action.category.id);

            return { ...state, categories: [...others, action.category].sort(byPosition) };
        }
        case 'feedsMoved':
            return { ...state, uncategorized: { unread: (state.uncategorized?.unread ?? 0) + action.unread } };
    }
}

export function readerCategoryHref(id: string): string {
    return `${CATEGORY_PAGE}/${id}`;
}

// Uncategorized comes first, as a built-in entry with an icon; then the reader's categories in their order.
export function readerShellCategories(state: ReaderCategoriesState): ShellCategory[] {
    const entries: ShellCategory[] = state.categories.map((category) => ({
        href: readerCategoryHref(category.id),
        name: category.name,
        color: fieldOrNone(category.color ?? undefined).color,
        count: category.unread,
    }));

    if (!state.uncategorized)
        return entries;

    const uncategorized = {
        href: readerCategoryHref(UNCATEGORIZED),
        name: UNCATEGORIZED_NAME,
        color: NO_FIELD.color,
        count: state.uncategorized.unread,
        icon: 'empty-inbox',
    } satisfies ShellCategory;

    return [uncategorized, ...entries];
}

// The color a new category starts on, from the categories' colors: the one fewest use, earliest in the palette on a
// tie. Lemon is left out, since it marks All items; it and No color stay one tap away in the picker.
const SUGGESTED_FIELDS = FIELDS.filter((field) => field !== BRAND_FIELD);

export function leastUsedField(colors: (FieldId | null)[]): FieldId {
    const uses = (id: FieldId) => colors.filter((color) => color === id).length;

    return SUGGESTED_FIELDS.reduce((best, field) => (uses(field.id) < uses(best.id) ? field : best)).id;
}

// "Design", "Design and Music", "Design, Music and Trips".
export function joinNames(names: string[]): string {
    if (names.length < 2)
        return names.join('');

    return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

function updateCategory(state: ReaderCategoriesState, id: string, change: Partial<Category>): ReaderCategoriesState {
    return { ...state, categories: state.categories.map((category) => (category.id === id ? { ...category, ...change } : category)) };
}

// The server's order: position, then id.
function byPosition(a: ReaderCategory, b: ReaderCategory): number {
    return a.position - b.position || a.id.localeCompare(b.id);
}
