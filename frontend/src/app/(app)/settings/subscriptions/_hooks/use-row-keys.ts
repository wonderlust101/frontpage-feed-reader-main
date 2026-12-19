'use client';

// Makes a view's rows one Tab stop (carrying the hint on how they move), as the sidebar's are; the moves come from
// rowKeyTarget. Only rows added since the last look are visited, so ticking a box in a long table costs nothing here.

import { useEffect, useRef } from 'react';
import { rowKeyTarget } from '../_lib/row-keys';

// Read by screen readers from the list it describes; rendered once by the manager.
export const ROW_KEYS_HINT_ID = 'row-keys-hint';

export const ROW_KEYS_HINT = 'Arrow keys move between rows and their controls.';

const ROW = '[data-row-key]';

const CONTROL = 'input[type="checkbox"], select, button, a[href]';

export function useRowKeys<T extends HTMLElement>() {
    const ref = useRef<T>(null);

    useEffect(() => {
        const list = ref.current;

        if (!list)
            return;

        let stop: HTMLElement | null = null;
        let frame = 0;

        function makeStop(control: HTMLElement) {
            if (stop && stop !== control) {
                stop.tabIndex = -1;
                stop.removeAttribute('aria-describedby');
            }

            control.tabIndex = 0;
            control.setAttribute('aria-describedby', ROW_KEYS_HINT_ID);
            stop = control;
        }

        // `root` and what it holds.
        function quiet(root: Element) {
            for (const control of [root, ...root.querySelectorAll(CONTROL)]) {
                if (control !== stop && control instanceof HTMLElement && isRowControl(control))
                    control.tabIndex = -1;
            }
        }

        // The stop left the page (its row was filtered out) or the screen (a phone hides the boxes): the first row's
        // first control takes over. Rows are looked at only until one has a control, as each look lays out the page.
        function keepStop() {
            if (stop?.isConnected && stop.checkVisibility())
                return;

            for (const row of list!.querySelectorAll<HTMLElement>(ROW)) {
                const [first] = controlsOf(row);

                if (first)
                    return makeStop(first);
            }
        }

        const added = new Set<Element>();
        const observer = new MutationObserver((records) => {
            for (const record of records) {
                for (const node of record.addedNodes) {
                    if (node instanceof Element)
                        added.add(node);
                }
            }

            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => {
                for (const node of added)
                    quiet(node);

                added.clear();
                keepStop();
            });
        });

        function onFocusIn(event: FocusEvent) {
            const control = event.target as HTMLElement;

            if (isRowControl(control))
                makeStop(control);
        }

        function onKeyDown(event: KeyboardEvent) {
            const control = event.target as HTMLElement;

            if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !isRowControl(control))
                return;

            const rows = Array.from(list!.querySelectorAll<HTMLElement>(ROW));
            const at = { row: rows.indexOf(control.closest<HTMLElement>(ROW)!), column: controlsOf(control.closest<HTMLElement>(ROW)!).indexOf(control) };
            const counted = new Map<number, HTMLElement[]>();
            const controlsAt = (row: number) => {
                if (!counted.has(row))
                    counted.set(row, controlsOf(rows[row]!));

                return counted.get(row)!;
            };
            const target = rowKeyTarget(event.key, at, rows.length, (row) => controlsAt(row).length);

            if (!target)
                return;

            event.preventDefault();

            // Into view by its row's scroll margin, so the sticky header (and a picked list's bar) never covers it: focus
            // alone leaves a control under the header be, as it counts as on screen. A row taller than the room left (large
            // text under a wrapped bar) lines up by its top, where its box is, as the sidebar's rows do.
            const next = controlsAt(target.row)[target.column];
            const row = rows[target.row];

            next?.focus({ preventScroll: true });

            if (row) {
                const page = getComputedStyle(document.documentElement);
                const own = getComputedStyle(row);
                const insets = [page.scrollPaddingTop, page.scrollPaddingBottom, own.scrollMarginTop, own.scrollMarginBottom];
                const room = insets.reduce((left, inset) => left - (parseFloat(inset) || 0), innerHeight);

                row.scrollIntoView({ block: row.offsetHeight > room ? 'start' : 'nearest' });
            }
        }

        quiet(list);
        keepStop();
        observer.observe(list, { childList: true, subtree: true });

        // Select mode shows or hides the boxes without changing the rows, so the stop is checked when it flips too; going
        // in, it moves to its row's box, the control Select is for.
        const manager = list.closest<HTMLElement>('[data-selecting]');
        const modeObserver = new MutationObserver(() => {
            const rowBox = stop?.closest(ROW)?.querySelector<HTMLElement>('input[type="checkbox"]');

            if (manager?.dataset.selecting === 'true' && rowBox?.checkVisibility() && isRowControl(rowBox))
                makeStop(rowBox);

            keepStop();
        });

        if (manager)
            modeObserver.observe(manager, { attributeFilter: ['data-selecting'] });

        list.addEventListener('focusin', onFocusIn);
        list.addEventListener('keydown', onKeyDown);
        window.addEventListener('resize', keepStop);

        return () => {
            cancelAnimationFrame(frame);
            observer.disconnect();
            modeObserver.disconnect();
            list.removeEventListener('focusin', onFocusIn);
            list.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('resize', keepStop);
        };
    }, []);

    return ref;
}

// A row's own box, link, select or button: not one inside a rename form or an open menu, which keep their Tab order.
function isRowControl(element: Element): element is HTMLElement {
    return element.matches(CONTROL) && element.closest(ROW) !== null && element.closest('form, [popover], dialog') === null;
}

function controlsOf(row: HTMLElement): HTMLElement[] {
    return Array.from(row.querySelectorAll<HTMLElement>(CONTROL)).filter(
        (control) => isRowControl(control) && control.closest(ROW) === row && control.checkVisibility(),
    );
}
