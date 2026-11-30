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
            className="tool-icon group relative max-lg:hidden"
        >
            <Icon name={isCollapsed ? 'sidebar-open' : 'sidebar-close'} />
            <span className="sr-only">{action}</span>
            {/* Shown on hover and on keyboard focus, so the [ shortcut is findable without a mouse; screen readers get it from aria-keyshortcuts. */}
            <span
                aria-hidden="true"
                className="pointer-events-none absolute top-full left-0 z-30 mt-2 rounded-toggle bg-on-field px-2.5 py-1.5 text-meta font-semibold whitespace-nowrap text-on-ink opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
            >
                {action} <kbd className="ml-1 rounded-tag border border-on-ink/30 px-1.5 font-sans">[</kbd>
            </span>
        </button>
    );
}
