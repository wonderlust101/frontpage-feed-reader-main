'use client';

// A list page's layout as a segmented radio group (arrows move and choose). On a page that follows its parent the checked
// segment says "from <parent>" (in a narrow header: icons, and the name alone); pressing it keeps the layout as its own.

import { PAGE_LAYOUTS, type PageLayout } from '@frontpage/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useRef, type KeyboardEvent } from 'react';
import { Icon } from '@/components/ui/icon';
import type { ItemScope } from '@/features/items/items-query';
import { usePageLayout } from '../_hooks/use-page-layout';
import { LAYOUT_ICONS, layoutName, possessive, readLayoutSources, resolveLayout } from '../_lib/resolve-layout';
import { SEGMENT, SEGMENTS } from '../_lib/segments';
import { NO_FOCUS, useScreenLibrary } from '../_lib/shared-library';

interface LayoutSwitcherProps {
    scope: ItemScope;
    className?: string;
}

const ARROW_STEPS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

export function LayoutSwitcher({ scope, className = '' }: LayoutSwitcherProps) {
    const client = useQueryClient();
    const { setPageLayout } = useScreenLibrary(NO_FOCUS);
    const { layout, own, parent, pageName } = usePageLayout(scope);
    const following = own === null ? parent : null;
    const descriptionId = useId();
    const groupRef = useRef<HTMLDivElement>(null);
    const description = own === null && parent ? `Uses ${possessive(parent.name)} layout (${layoutName(layout)})` : `${pageName} layout: ${layoutName(layout)}`;

    // Undo calls this before the layout it brings back is drawn; the cache has it already, so its radio is found from there.
    function refocus() {
        const shown = resolveLayout(scope, readLayoutSources(client)).layout;

        groupRef.current?.querySelector<HTMLElement>(`[data-layout="${shown}"]`)?.focus();
    }

    // The checked layout pressed again changes nothing on a page that already owns it; on one using its parent's, it keeps
    // that layout as the page's own (R16), which drops the "from" line.
    function choose(next: PageLayout) {
        if (next !== layout || following)
            void setPageLayout(scope, next, refocus);
    }

    function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
        const step = ARROW_STEPS[event.key];

        if (!step)
            return;

        event.preventDefault();

        const next = PAGE_LAYOUTS[(PAGE_LAYOUTS.indexOf(layout) + step + PAGE_LAYOUTS.length) % PAGE_LAYOUTS.length];

        if (!next)
            return;

        choose(next);
        groupRef.current?.querySelector<HTMLElement>(`[data-layout="${next}"]`)?.focus();
    }

    // A layout changing under focus in the group (a refused save going back, Ctrl/Cmd+Z) takes it to the checked radio, the one tab stop.
    useEffect(() => {
        if (groupRef.current?.contains(document.activeElement))
            groupRef.current.querySelector<HTMLElement>(`[data-layout="${layout}"]`)?.focus();
    }, [layout]);

    // A page the reader's lists don't hold (yet) has nothing to save a layout to.
    if (!pageName)
        return null;

    return (
        <>
            <div ref={groupRef} role="radiogroup" aria-label="Layout" aria-describedby={descriptionId} title={description} onKeyDown={handleKeyDown} className={`${SEGMENTS} ${className}`}>
                {PAGE_LAYOUTS.map((value) => {
                    const isChecked = value === layout;

                    return (
                        <button
                            key={value}
                            type="button"
                            role="radio"
                            aria-checked={isChecked}
                            tabIndex={isChecked ? 0 : -1}
                            data-layout={value}
                            onClick={() => choose(value)}
                            className={`${SEGMENT} @max-[40em]:min-w-11 @max-[40em]:justify-center @max-[40em]:gap-0.5 @max-[40em]:flex-col @max-[40em]:px-2 ${isChecked ? 'bg-ink text-ground' : 'hover:bg-ground-2'}`}
                        >
                            <Icon name={LAYOUT_ICONS[value]} size="inline" />
                            <span className="flex min-w-0 flex-col text-left leading-tight">
                                <span className="@max-[40em]:sr-only">{layoutName(value)}</span>
                                {isChecked && following && (
                                    <span className="max-w-[12em] truncate text-[0.75em] leading-none font-medium opacity-85 @max-[40em]:max-w-[6em]">
                                        {/* The space keeps "List from All items" two words for a screen reader. */}
                                        {' '}
                                        <span className="@max-[40em]:sr-only">from </span>
                                        {following.name}
                                    </span>
                                )}
                            </span>
                        </button>
                    );
                })}
            </div>
            <span id={descriptionId} hidden>
                {description}
            </span>
        </>
    );
}
