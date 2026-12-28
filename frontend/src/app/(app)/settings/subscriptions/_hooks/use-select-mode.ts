// Leaving a selection or select mode, with focus going somewhere that is still on the page.

import { useEffect, useEffectEvent } from 'react';
import { useTourState } from '../../../_lib/tour-store';
import { focusLibraryRow } from '../_lib/focus-library-row';
import { useSettings, useSettingsStore } from '../_lib/settings-store';

export function useSelectMode() {
    const settings = useSettingsStore();
    const { actions } = settings.getState();
    const isSelecting = useSettings((state) => state.isSelecting);
    const isTouring = useTourState((state) => state.tour.kind === 'running');

    // The bar (and its Clear) goes away, so focus returns to the row last picked, or else the header's box or the search.
    function clearSelection() {
        const key = settings.getState().lastToggled;

        actions.clearSelection();
        requestAnimationFrame(() => {
            const fallback = document.querySelector<HTMLElement>('[data-select-all]') ?? document.querySelector<HTMLElement>('input[type="search"]');

            if (key && document.querySelector(`[data-row-key="${CSS.escape(key)}"]`)) {
                focusLibraryRow(key);
            } else {
                fallback?.focus();
            }
        });
    }

    // Select turns the boxes on; Done (or Escape) turns them off and lets the selection go. Focus stays where it is (on
    // Done, now Select), unless it was on a box that is about to hide: then it goes to that row's ⋯. In the selection
    // bar, which goes with the selection, it goes back to the row last picked, or else to Select.
    function setSelecting(next: boolean) {
        const active = document.activeElement;
        const key = settings.getState().lastToggled;

        actions.setSelecting(next);

        if (next)
            return;

        actions.clearSelection();

        // The list head's box has no row: focus goes to Select, which Done becomes.
        if (active instanceof HTMLInputElement && active.type === 'checkbox') {
            (active.closest('[data-row-key]')?.querySelector<HTMLElement>('.row-menu-trigger') ?? visibleSelectButton())?.focus();
        } else if (active?.closest('[data-bottom-bar]')) {
            requestAnimationFrame(() => (key && document.querySelector(`[data-row-key="${CSS.escape(key)}"]`) ? focusLibraryRow(key) : visibleSelectButton()?.focus()));
        }
    }

    // Escape leaves select mode, unless it belongs to a menu, sheet or dialog, or to a field (which keeps its own Escape).
    // Heard on the document: a row ticked by a tap leaves focus outside the manager. A tour ends with it instead, and puts
    // back only what was its own.
    const leaveOnEscape = useEffectEvent((event: KeyboardEvent) => {
        const target = event.target instanceof Element ? event.target : null;

        if (event.key === 'Escape' && !event.defaultPrevented && !isTouring && !target?.closest('[popover], dialog, input:not([type="checkbox"]), textarea, select'))
            setSelecting(false);
    });

    useEffect(() => {
        if (!isSelecting)
            return;

        const listener = (event: KeyboardEvent) => leaveOnEscape(event);

        document.addEventListener('keydown', listener);

        return () => document.removeEventListener('keydown', listener);
    }, [isSelecting]);

    return { clearSelection, setSelecting };
}

function visibleSelectButton() {
    return [...document.querySelectorAll<HTMLElement>('[data-select-toggle]')].find((button) => button.checkVisibility());
}
