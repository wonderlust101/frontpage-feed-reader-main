// Moves focus to a sidebar row after it changes, trying the next target when a row is gone. Panel and drawer both draw
// every row, so the visible link gets it; a target is an href, or a row key where an href shows twice.

import { UNCATEGORIZED, type Subscription } from '@frontpage/shared';
import { rowKey } from '@/components/app-shell/arrange/arrange-kit';
import { READER_HOME, readerCategoryHref, readerFeedHref } from '@/lib/routes';
import { focusWhenShown } from './focus-when-shown';

// With no target on screen (Settings has taken the sidebar over), the page's main region takes focus.
export function focusCategoryRow(...targets: string[]) {
    focusWhenShown(targets.map((target) =>
        target.startsWith('/') ? `[data-category-list] a[href="${CSS.escape(target)}"]` : `[data-category-list] [data-row-key="${CSS.escape(target)}"] a[data-row-link]`));
}

// After a move, an unpin, or Undo or Dismiss on its toast: each feed's row where one is drawn (pinned, or under a category
// in `expanded`), by its key in that group, else its category's, so focus never rests on a row that is going.
export function focusFeedRows(moved: Subscription[], expanded: ReadonlySet<string>) {
    const categoryHrefs = moved.map((feed) => readerCategoryHref(feed.categoryId ?? UNCATEGORIZED));
    const drawn = moved.filter((feed) => feed.pinPosition !== null || expanded.has(readerCategoryHref(feed.categoryId ?? UNCATEGORIZED)));

    focusCategoryRow(...drawn.map((feed) => rowKey(feed.pinPosition === null ? 'feeds' : 'pinned', readerFeedHref(feed.feedId))), ...categoryHrefs, READER_HOME);
}
