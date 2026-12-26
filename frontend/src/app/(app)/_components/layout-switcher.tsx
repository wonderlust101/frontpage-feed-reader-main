'use client';

// A list page's layout as a labelled segmented radio group (arrows move and choose), in the header's toolbar. Beside it,
// "from <parent>" on a page that follows its parent; pressing the checked segment keeps it ("Kept for this page").

import { PAGE_LAYOUTS, type PageLayout } from '@frontpage/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Icon } from '@/components/ui/icon';
import type { ItemScope } from '@/features/items/items-query';
import { usePageLayout } from '../_hooks/use-page-layout';
import { possessive, readLayoutSources, resolveLayout } from '../_lib/resolve-layout';
import { SEGMENT, SEGMENT_OFF, SEGMENT_ON, SEGMENTS } from '@/components/ui/segments';
import { useLayoutActions } from '../_lib/shared-library';
import { LAYOUT_ICONS, layoutName } from '@/features/items/page-layouts';
import { isMotionReduced } from '@/lib/preferences/reduced-motion';
import { tokenEasing } from '@/lib/token-easing';

interface LayoutSwitcherProps {
    scope: ItemScope;
    className?: string;
}

const ARROW_STEPS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

export function LayoutSwitcher({ scope, className = '' }: LayoutSwitcherProps) {
    const client = useQueryClient();
    const { setPageLayout } = useLayoutActions();
    const { layout, own, parent, pageName } = usePageLayout(scope);
    const following = own === null ? parent : null;
    const descriptionId = useId();
    // The page whose parent's layout was just kept as its own, so the line can say so in place of "from <parent>".
    const [keptFor, setKeptFor] = useState<string | null>(null);
    const note = following ? `from ${following.name}` : keptFor !== null && keptFor === pageName ? 'Kept for this page' : null;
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
        if (next === layout && !following)
            return;

        setKeptFor(next === layout ? (pageName ?? null) : null);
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

    // One Lemon block sits behind the segments and slides to the checked one (180ms), stretching from the old one's width:
    // a FLIP on translate and scale, so it never lays anything out. Until it is placed (before hydration) the checked
    // segment wears the Lemon itself; a resize places it again without sliding.
    const blockRef = useRef<HTMLSpanElement>(null);
    const placedRef = useRef<{ x: number; width: number } | null>(null);

    useLayoutEffect(() => {
        const group = groupRef.current;
        const block = blockRef.current;

        if (!group || !block)
            return;

        function place(slide: boolean) {
            const checked = group?.querySelector<HTMLElement>('[aria-checked="true"]');

            if (!checked || !block || !group)
                return;

            // Inside the segment's divider, as its own on look sits, so the divider still shows.
            const next = { x: checked.offsetLeft + checked.clientLeft, width: checked.clientWidth };
            const from = placedRef.current;

            block.style.translate = `${next.x}px 0`;
            block.style.width = `${next.width}px`;
            // An end segment rounds its outer corners; a middle one is square.
            block.style.borderRadius = getComputedStyle(checked).borderRadius;
            group.dataset.slid = '';
            placedRef.current = next;

            if (slide && from && from.x !== next.x && !isMotionReduced())
                block.animate([{ translate: `${from.x}px 0`, scale: `${from.width / next.width} 1` }, { translate: `${next.x}px 0`, scale: '1 1' }], {
                    duration: 180,
                    easing: tokenEasing('out'),
                });
        }

        place(true);

        const observer = new ResizeObserver(() => place(false));

        observer.observe(group);

        return () => observer.disconnect();
    }, [layout]);

    // A page the reader's lists don't hold (yet) has nothing to save a layout to.
    if (!pageName)
        return null;

    return (
        <div className={`flex min-w-0 flex-wrap items-center gap-x-3.5 gap-y-1.5 ${className}`}>
            <div ref={groupRef} role="radiogroup" aria-label="Layout" aria-describedby={descriptionId} title={description} onKeyDown={handleKeyDown} className={`${SEGMENTS} slide-segments relative`}>
                <span ref={blockRef} aria-hidden="true" className="slide-block" />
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
                            className={`${SEGMENT} ${isChecked ? SEGMENT_ON : SEGMENT_OFF}`}
                        >
                            <Icon name={LAYOUT_ICONS[value]} size="inline" />
                            {layoutName(value)}
                        </button>
                    );
                })}
            </div>
            {/* Beside the group, not in a segment, so picking a layout moves nothing; the group's description says it too. Where
                it doesn't fit beside the group (a phone, a long name) it wraps onto its own line, whole. */}
            {note && (
                <span aria-hidden="true" className="min-w-0 flex-[1_1_12em] text-meta text-muted">
                    {note}
                </span>
            )}
            <span id={descriptionId} hidden>
                {description}
            </span>
        </div>
    );
}
