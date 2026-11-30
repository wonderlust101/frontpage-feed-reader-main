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
        // [ is a single-character shortcut, so it only works while focus is in the shell's header or sidebar (WCAG
        // 2.1.4): a stray keystroke or speech command elsewhere never moves the sidebar. Never while typing.
        function toggleOnBracket(event: KeyboardEvent) {
            const isInShell = event.target instanceof Element && event.target.closest(`header, #${panelId}`) !== null;

            if (event.key === '[' && isInShell && !isTypingTarget(event.target) && !event.metaKey && !event.ctrlKey && !event.altKey)
                setSidebar(nextChoice);
        }

        window.addEventListener('keydown', toggleOnBracket);

        return () => window.removeEventListener('keydown', toggleOnBracket);
    }, [nextChoice, panelId, setSidebar]);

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
                className="pointer-events-none absolute top-1/2 left-full z-30 ml-2 -translate-y-1/2 rounded-toggle bg-on-field px-2.5 py-1.5 text-meta font-semibold whitespace-nowrap text-on-ink opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
            >
                {action} <kbd className="ml-1 rounded-tag border border-on-ink/30 px-1.5 font-sans">[</kbd>
            </span>
        </button>
    );
}
