'use client';

// The sidebar's first row: the choice is a saved preference set on <html> before the first paint, so the sidebar never
// flashes open. From lg up only: below it the drawer's menu button takes this place.

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Icon } from '@/components/ui/icon';
import { createHtmlPreference } from '@/lib/preferences/html-preference';
import { SAVED_PREFERENCES } from '@/lib/preferences/saved-preferences';
import { DESKTOP } from '@/lib/breakpoints';
import { isTypingTarget } from '@/lib/typing-target';

const useSidebarCollapsed = createHtmlPreference(SAVED_PREFERENCES.sidebar);

export function SidebarToggle({ panelId }: { panelId: string }) {
    const [sidebar, setSidebar] = useSidebarCollapsed();
    const buttonRef = useRef<HTMLButtonElement>(null);
    const isCollapsed = sidebar === 'collapsed';
    const action = isCollapsed ? 'Show sidebar' : 'Hide sidebar';
    // Escape hides the hint until the pointer or focus leaves (WCAG 1.4.13: it may cover All items for a moment).
    const [isHintDismissed, setHintDismissed] = useState(false);

    // Collapsing hides the list, so its open preview closes and focus that was in it moves to this button, where [ (or
    // Enter) brings the list back.
    function toggle() {
        if (!isCollapsed) {
            const panel = document.getElementById(panelId);

            panel?.querySelectorAll<HTMLElement>(':popover-open').forEach((popover) => popover.hidePopover());

            if (panel?.contains(document.activeElement))
                buttonRef.current?.focus();
        }

        setSidebar(isCollapsed ? 'auto' : 'collapsed');
    }

    // [ only works where the toggle exists (lg up) and while focus is in the header or sidebar, so a stray keystroke or
    // speech command never moves the sidebar (WCAG 2.1.4).
    const toggleOnBracket = useEffectEvent((event: KeyboardEvent) => {
        const isInShell = event.target instanceof Element && event.target.closest(`header, #${panelId}`) !== null;
        // German, Nordic and other layouts type [ with AltGr, which browsers also report as Ctrl+Alt.
        const hasModifier = event.metaKey || ((event.ctrlKey || event.altKey) && !event.getModifierState('AltGraph'));

        if (event.key !== '[' || hasModifier || isTypingTarget(event.target))
            return;

        if (isInShell && window.matchMedia(DESKTOP).matches)
            toggle();
    });

    useEffect(() => {
        function dismissHint(event: KeyboardEvent) {
            if (event.key === 'Escape')
                setHintDismissed(true);
        }

        window.addEventListener('keydown', dismissHint);

        return () => window.removeEventListener('keydown', dismissHint);
    }, []);

    useEffect(() => {
        window.addEventListener('keydown', toggleOnBracket);

        return () => window.removeEventListener('keydown', toggleOnBracket);
    }, []);

    return (
        <button
            ref={buttonRef}
            type="button"
            aria-controls={panelId}
            aria-expanded={!isCollapsed}
            aria-keyshortcuts="["
            onClick={toggle}
            onMouseLeave={() => setHintDismissed(false)}
            onBlur={() => setHintDismissed(false)}
            className="tool-icon group relative max-lg:hidden"
        >
            <Icon name={isCollapsed ? 'sidebar-open' : 'sidebar-close'} size="text" />
            <span className="sr-only">Sidebar</span>
            {/* On hover and keyboard focus, so [ is findable without a mouse (screen readers get aria-keyshortcuts). */}
            {/* Under the button while the sidebar is open (it may cover All items for a moment); beside it in the rail. While */}
            {/* shown the pointer can rest on it (an 8px bridge spans the gap), Escape hides it, and forced colors draw its edge. */}
            <span
                aria-hidden="true"
                className={`pointer-events-none absolute top-full left-0 z-30 mt-2 sidebar-collapsed:top-1/2 sidebar-collapsed:left-full sidebar-collapsed:mt-0 sidebar-collapsed:ml-2 sidebar-collapsed:-translate-y-1/2 rounded-toggle border border-transparent bg-on-field px-2.5 py-1.5 text-meta font-semibold whitespace-nowrap text-on-ink opacity-0 transition-opacity duration-150 before:absolute before:-inset-2 before:content-[''] ${isHintDismissed ? '' : 'group-hover:pointer-events-auto group-hover:opacity-100 group-focus-visible:opacity-100'}`}
            >
                {action} <kbd className="ml-1 rounded-tag border border-on-ink/30 px-1.5 font-sans">[</kbd>
            </span>
        </button>
    );
}
