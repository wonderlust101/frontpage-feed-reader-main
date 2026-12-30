'use client';

// A list's layouts as a labelled segmented radio group (arrows move and choose). One Lemon block sits behind the segments and
// slides to the checked one. The caller keeps the choice (layout-switcher.tsx; the landing's picture of it).

import { PAGE_LAYOUTS, type PageLayout } from '@frontpage/shared';
import { useEffect, useLayoutEffect, useRef, type KeyboardEvent, type RefObject } from 'react';
import { Icon } from '@/components/ui/icon';
import { SEGMENT, SEGMENT_OFF, SEGMENT_ON, SEGMENTS } from '@/components/ui/segments';
import { isMotionReduced } from '@/lib/preferences/reduced-motion';
import { tokenEasing } from '@/lib/token-easing';
import { LAYOUT_ICONS, layoutName } from '../page-layouts';

interface LayoutSegmentsProps {
    layout: PageLayout;
    // The checked layout pressed again calls it too.
    onChoose: (layout: PageLayout) => void;
    label: string;
    describedBy?: string;
    title?: string;
    // The group, whose radios are found by data-layout.
    groupRef: RefObject<HTMLDivElement | null>;
}

const ARROW_STEPS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

export function LayoutSegments({ layout, onChoose, label, describedBy, title, groupRef }: LayoutSegmentsProps) {
    function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
        // With Alt, Ctrl or ⌘ the arrows are the browser's (Alt+← is Back).
        if (event.altKey || event.ctrlKey || event.metaKey)
            return;

        const step = ARROW_STEPS[event.key];

        if (!step)
            return;

        event.preventDefault();

        const next = PAGE_LAYOUTS[(PAGE_LAYOUTS.indexOf(layout) + step + PAGE_LAYOUTS.length) % PAGE_LAYOUTS.length];

        if (!next)
            return;

        onChoose(next);
        groupRef.current?.querySelector<HTMLElement>(`[data-layout="${next}"]`)?.focus();
    }

    // A layout changing under focus in the group (a refused save going back, Ctrl/Cmd+Z) takes it to the checked radio, the one tab stop.
    useEffect(() => {
        if (groupRef.current?.contains(document.activeElement))
            groupRef.current.querySelector<HTMLElement>(`[data-layout="${layout}"]`)?.focus();
    }, [layout, groupRef]);

    // The block slides in 180ms, stretching from the old segment's width: a FLIP on translate and scale, so it never lays
    // anything out. Until it is placed (before hydration) the checked segment wears the Lemon itself; a resize places it
    // again without sliding.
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
    }, [layout, groupRef]);

    return (
        <div ref={groupRef} data-tour="page-layout" role="radiogroup" aria-label={label} aria-describedby={describedBy} title={title} onKeyDown={handleKeyDown} className={`${SEGMENTS} slide-segments relative`}>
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
                        onClick={() => onChoose(value)}
                        className={`${SEGMENT} ${isChecked ? SEGMENT_ON : SEGMENT_OFF}`}
                    >
                        <Icon name={LAYOUT_ICONS[value]} size="inline" />
                        {layoutName(value)}
                    </button>
                );
            })}
        </div>
    );
}
