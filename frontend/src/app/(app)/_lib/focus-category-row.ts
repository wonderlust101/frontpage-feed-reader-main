// Moves focus to a sidebar row after it changes, trying the next target when a row is gone. Panel and drawer both draw
// every row, so the visible link gets it; a target is an href, or a row key (by id, which a rename leaves alone).

import { UNCATEGORIZED, type Subscription } from '@frontpage/shared';
import { rowKey } from '@/components/app-shell/arrange/arrange-kit';
import { READER_HOME } from '@/lib/routes';
import { focusWhenShown } from './focus-when-shown';

// With no target on screen (Settings has taken the sidebar over), the page's main region takes focus.
export function focusCategoryRow(...targets: string[]) {
    focusWhenShown(targets.map(rowSelector));
}

function rowSelector(target: string): string {
    return target.startsWith('/')
        ? `[data-category-list] a[href="${CSS.escape(target)}"]`
        : `[data-category-list] [data-row-key="${CSS.escape(target)}"] a[data-row-link]`;
}

// A category's row keys, by its id: among the pins or the categories (a category is drawn in one), or built in.
export function categoryRowKeys(categoryId: string): string[] {
    return categoryId === UNCATEGORIZED ? [rowKey('built-in', categoryId)] : [rowKey('pinned', categoryId), rowKey('categories', categoryId)];
}

// After a move, an unpin, or Undo or Close on its toast: each feed's row where one is drawn (pinned, or under a category
// in `expanded`, by id), by its key in that group, else its category's, so focus never rests on a row that is going. Discover
// has no sidebar: there it is the feed's own Follow button.
export function focusFeedRows(moved: Subscription[], expanded: ReadonlySet<string>) {
    const categoryIds = moved.map((feed) => feed.categoryId ?? UNCATEGORIZED);
    const drawn = moved.filter((feed) => feed.pinPosition !== null || expanded.has(feed.categoryId ?? UNCATEGORIZED));

    const rows = [...drawn.map((feed) => rowKey(feed.pinPosition === null ? 'feeds' : 'pinned', feed.feedId)), ...categoryIds.flatMap(categoryRowKeys), READER_HOME];
    const cards = moved.map((feed) => `[data-feed="${CSS.escape(feed.slug)}"] .discover-follow button`);

    focusWhenShown([...rows.map(rowSelector), ...cards]);
}
