// The category list's keys as plain decisions, so they can be tested without a page: ↑/↓/Home/End between rows,
// type-ahead on the rows' names, and → / ← in the tree of categories and their feeds (hooks/use-list-keys.ts acts on them).

import { rowKey, type RowGroup } from '../arrange/arrange-kit';
import { rowId, type ShellCategory } from '../nav-entries';

// A row as the list draws it: its key, its group, and what it shows.
export interface Entry { key: string; group: RowGroup; row: ShellCategory }

// The letters typed so far, and when the last one came.
export interface TypedRun { text: string; at: number }

// How soon the next letter has to come to join the name being typed.
export const TYPE_AHEAD_MS = 700;

export const NAV_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'];

// The row ↑, ↓, Home or End goes to, or undefined at the list's ends (and for any other key).
export function nextIndex(key: string, index: number, count: number): number | undefined {
    const next = ({ ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: count - 1 } as Partial<Record<string, number>>)[key];

    return next === undefined || next < 0 || next >= count ? undefined : next;
}

// A printable key with no modifier; a space only continues a name already being typed ("World n").
export function isTypeAhead(key: string, modifiers: { altKey: boolean; ctrlKey: boolean; metaKey: boolean }, timeStamp: number, typed: TypedRun): boolean {
    if (key.length !== 1 || modifiers.altKey || modifiers.ctrlKey || modifiers.metaKey)
        return false;

    return key !== ' ' || timeStamp - typed.at < TYPE_AHEAD_MS;
}

// Letters typed within a moment of each other make one prefix, and the match is the next row whose name starts with it;
// the same letter again goes on to the next such row. `index` is the row focused now; `match` is null when none fits.
export function typeAhead(
    typed: TypedRun,
    key: string,
    timeStamp: number,
    titles: string[],
    index: number,
): { typed: TypedRun; match: number | null } {
    const isRun = timeStamp - typed.at < TYPE_AHEAD_MS;
    const text = (isRun ? typed.text : '') + key.toLocaleLowerCase();
    const isOneLetter = [...text].every((letter) => letter === text[0]);
    const prefix = isOneLetter ? text.charAt(0) : text;
    const start = isOneLetter ? index + 1 : index;
    const order = [...titles.keys()];
    const match = [...order.slice(start), ...order.slice(0, start)].find((at) => titles[at]?.toLocaleLowerCase().startsWith(prefix));

    return { typed: { text, at: timeStamp }, match: match ?? null };
}

// → shows a category's feeds, then goes to the first; ← hides them, or from a feed goes up to its category. A row to
// focus (by key), a category to fold or unfold (by href), or nothing to do.
export function treeStep(
    entries: Entry[],
    entry: Entry,
    isRight: boolean,
    isOpen: (row: ShellCategory) => boolean,
): { focus: string } | { toggle: string } | null {
    if (entry.group === 'feeds') {
        if (isRight)
            return null;

        const parent = entries.findLast((candidate) => candidate.group !== 'feeds' && candidate.row.feeds?.some((feed) => feed.href === entry.row.href));

        return parent ? { focus: parent.key } : null;
    }

    // A category, pinned or not, or Uncategorized; a pinned feed has no feeds.
    if (!entry.row.feeds?.length)
        return null;

    if (isRight && isOpen(entry.row)) {
        const first = entry.row.feeds[0];

        return first ? { focus: rowKey('feeds', rowId(first)) } : null;
    }

    return isRight !== isOpen(entry.row) ? { toggle: rowId(entry.row) } : null;
}
