'use client';

// The choice is a saved preference set on <html> before the first paint, so the sidebar never flashes open. From lg
// up only: below it the drawer's menu button takes this place.

import { useEffect } from 'react';
import { Icon } from '@/components/ui/icon';
import { createHtmlPreference } from '@/lib/html-preference';
import { SAVED_PREFERENCES } from '@/lib/saved-preferences';
import { isTypingTarget } from '@/lib/typing-target';

export const useSidebar = createHtmlPreference(SAVED_PREFERENCES.sidebar);

export function SidebarToggle({ panelId }: { panelId: string }) {
    const [sidebar, setSidebar] = useSidebar();
    const isCollapsed = sidebar === 'collapsed';
    const action = isCollapsed ? 'Show sidebar' : 'Hide sidebar';
    const nextChoice = isCollapsed ? 'auto' : 'collapsed';

    useEffect(() => {
        // Toggles on [ outside text fields, so typing a bracket in search or a form never moves the sidebar.
        function toggleOnBracket(event: KeyboardEvent) {
            if (event.key === '[' && !isTypingTarget(event.target) && !event.metaKey && !event.ctrlKey && !event.altKey)
                setSidebar(nextChoice);
        }

        window.addEventListener('keydown', toggleOnBracket);

        return () => window.removeEventListener('keydown', toggleOnBracket);
    }, [nextChoice, setSidebar]);

    return (
        <button
            type="button"
            aria-controls={panelId}
            aria-expanded={!isCollapsed}
            aria-keyshortcuts="["
            onClick={() => setSidebar(nextChoice)}
            title={`${action} ([)`}
            className="tool-button max-lg:hidden"
        >
            <Icon name={isCollapsed ? 'sidebar-open' : 'sidebar-close'} />
            <span className="sr-only">{action}</span>
        </button>
    );
}
