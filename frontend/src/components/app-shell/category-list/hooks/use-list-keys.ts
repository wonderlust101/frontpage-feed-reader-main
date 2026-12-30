// The category list's keyboard, as docs/interface.md, "The sidebar", lists it: Shift+F10 or the Menu key opens a row's menu,
// Alt+↑/↓ moves a pin or category, ↑/↓/Home/End and type-ahead go between rows, and → / ← open and close categories.

import { useRef, type KeyboardEvent, type RefObject } from 'react';
import type { Arrange } from '../../arrange/arrange-kit';
import { isTypeAhead, NAV_KEYS, nextIndex, treeStep, typeAhead, type Entry, type TypedRun } from '../list-keys';
import type { ShellCategory } from '../../nav-entries';
import { focusRow, ROW_LINK } from '../../row-focus';

interface ListKeysOptions {
    listRef: RefObject<HTMLElement | null>;
    entries: Entry[];
    isOpen: (row: ShellCategory) => boolean;
    arrange?: Arrange;
    canMovePins: boolean;
    canMoveCategories: boolean;
    onToggleExpanded?: (id: string) => void;
}

// Returns the list's onKeyDown.
export function useListKeys({ listRef, entries, isOpen, arrange, canMovePins, canMoveCategories, onToggleExpanded }: ListKeysOptions) {
    const typed = useRef<TypedRun>({ text: '', at: 0 });

    return function onKeyDown(event: KeyboardEvent<HTMLElement>) {
        const link = event.target instanceof HTMLElement ? event.target.closest<HTMLAnchorElement>(ROW_LINK) : null;
        const item = link?.closest<HTMLElement>('[data-row-key]');
        const entry = entries.find((candidate) => candidate.key === item?.dataset.rowKey);

        if (!link)
            return;

        if (event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey)) {
            event.preventDefault();
            link.parentElement?.querySelector<HTMLButtonElement>('.row-menu-trigger')?.click();

            return;
        }

        if (entry && event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
            const movable = (entry.group === 'pinned' && canMovePins) || (entry.group === 'categories' && canMoveCategories);

            if (movable && arrange && (entry.group === 'pinned' || entry.group === 'categories')) {
                event.preventDefault();
                arrange.onMove(entry.row, entry.group, event.key === 'ArrowUp' ? 'up' : 'down');
                requestAnimationFrame(() => focusRow(listRef, entry.key));
            }

            return;
        }

        // The rest are the plain keys: with Alt, Ctrl or ⌘ they're the browser's or the system's (Alt+← is Back), and so are
        // the arrows, Home and End with Shift (selection); a capital typed with Shift still finds a row.
        if (event.altKey || event.ctrlKey || event.metaKey || (event.shiftKey && NAV_KEYS.includes(event.key)))
            return;

        if (entry && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
            event.preventDefault();

            const step = treeStep(entries, entry, event.key === 'ArrowRight', isOpen);

            if (step && 'focus' in step)
                focusRow(listRef, step.focus);
            else if (step)
                onToggleExpanded?.(step.toggle);

            return;
        }

        const links = Array.from(event.currentTarget.querySelectorAll<HTMLAnchorElement>(ROW_LINK));
        const index = links.indexOf(link);

        if (isTypeAhead(event.key, event, event.timeStamp, typed.current)) {
            const { typed: run, match } = typeAhead(typed.current, event.key, event.timeStamp, links.map((candidate) => candidate.title), index);

            typed.current = run;

            if (match !== null) {
                event.preventDefault();
                links[match]?.focus();
            }

            return;
        }

        const next = nextIndex(event.key, index, links.length);

        // At the list's ends too: the key would scroll the phone drawer, and the row with it, under the logo.
        if (NAV_KEYS.includes(event.key))
            event.preventDefault();

        if (next !== undefined)
            links[next]?.focus();
    };
}
