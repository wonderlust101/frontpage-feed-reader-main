// Hears when the menu, sheet or dialog that a control opens has opened, and when it has closed again: that is how a step is
// done by doing it, whichever way it was opened (Ctrl K never presses the button).

import { useEffect, useEffectEvent } from 'react';
import { OPEN_LAYERS, openLayerOf } from '../controls';

export function useControlLayer(target: string | null, onChange: (isOpen: boolean) => void) {
    const report = useEffectEvent(onChange);

    useEffect(() => {
        if (target === null)
            return;

        const name = target;
        let opened: Element | null = null;

        function look() {
            // Gone from the page counts as closed.
            if (opened?.isConnected && opened.matches(OPEN_LAYERS))
                return;

            const before = opened;

            opened = openLayerOf(name);

            if (opened)
                report(true);
            else if (before)
                report(false);
        }

        // Older browsers open a dialog without a toggle event.
        const changes = new MutationObserver(look);

        changes.observe(document.body, { subtree: true, childList: true, attributeFilter: ['open'] });
        window.addEventListener('toggle', look, true);
        look();

        return () => {
            changes.disconnect();
            window.removeEventListener('toggle', look, true);
        };
    }, [target]);
}
