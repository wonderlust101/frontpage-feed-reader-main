'use client';

// Rows that come and go in a list (each marked data-row-key): a new one drops in, a deleted one fades where it stood, and
// the rest slide to their new places (FLIP). Only data changes move anything: folding, filtering and drags do not.

import { useLayoutEffect, useRef, type RefObject } from 'react';
import { isMotionReduced } from '@/lib/preferences/reduced-motion';
import { tokenEasing } from '@/lib/token-easing';

interface Row {
    node: HTMLElement;
    top: number;
    left: number;
    width: number;
}

interface Drawn {
    order: string;
    data: Set<string>;
    rows: Map<string, Row>;
    wasDragging: boolean;
}

const FLIP_ID = 'row-flip';
// Past this many rows a change only fades in and out: sliding hundreds of rows at once would stutter.
const MAX_SLIDING = 150;
const UNMEASURED = { top: 0, left: 0, width: 0 };

// `dataKeys`: every row the data holds, shown or not (a folded category's feeds too), in order. `ghosts`: a deleted row
// fades where it stood, laid over the list; off for a <table>, where a row can't be laid over the others.
export function useRowMotion(containerRef: RefObject<HTMLElement | null>, dataKeys: readonly string[], ghosts = true) {
    const drawn = useRef<Drawn | null>(null);
    const order = dataKeys.join('\n');

    // No dependencies: every render measures, so the places compared are always the last drawn.
    useLayoutEffect(() => {
        const container = containerRef.current;

        if (!container)
            return;

        const before = drawn.current;
        const rows = new Map<string, Row>();
        const nodes = container.querySelectorAll<HTMLElement>('[data-row-key]');
        // A long list is not measured at all (a Settings table of 2000 feeds), so it only fades rows in.
        const slides = nodes.length <= MAX_SLIDING;

        for (const node of nodes) {
            const key = node.dataset.rowKey;

            if (key && !rows.has(key))
                rows.set(key, { node, ...(slides ? placeIn(node, container) : UNMEASURED) });
        }

        const data = new Set(order.split('\n'));
        const isDragging = Boolean(container.querySelector('[data-dragging]'));

        drawn.current = { order, data, rows, wasDragging: isDragging };

        if (!before || before.order === order || isDragging || before.wasDragging)
            return;

        const isReduced = isMotionReduced();
        // Read once: each read restyles the page, which a whole import of rows arriving would do hundreds of times.
        const easing = tokenEasing('out');

        for (const [key, row] of rows)
            if (!before.data.has(key))
                arrive(row.node, isReduced, easing);

        if (ghosts && slides)
            for (const [key, row] of before.rows)
                if (!data.has(key) && !row.node.isConnected)
                    fadeOut(container, row, isReduced);

        if (isReduced || !slides || before.rows.size > MAX_SLIDING)
            return;

        for (const [key, row] of rows) {
            const was = before.rows.get(key);
            const dy = was ? was.top - row.top : 0;

            if (Math.abs(dy) > 1) {
                for (const running of row.node.getAnimations())
                    if (running.id === FLIP_ID)
                        running.cancel();

                row.node.animate([{ translate: `0 ${dy}px` }, { translate: '0 0' }], { id: FLIP_ID, duration: 180, easing });
            }
        }
    });
}

// Where a row's box sits in the container, as laid out (offsets ignore a running slide's translate).
function placeIn(node: HTMLElement, container: HTMLElement): Omit<Row, 'node'> {
    let top = 0;
    let left = 0;
    let at: HTMLElement | null = node;

    while (at && at !== container) {
        top += at.offsetTop;
        left += at.offsetLeft;
        at = at.offsetParent instanceof HTMLElement ? at.offsetParent : null;
    }

    return { top, left, width: node.offsetWidth };
}

function arrive(node: HTMLElement, isReduced: boolean, easing: string) {
    node.animate(isReduced ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, translate: '0 -6px' }, { opacity: 1, translate: '0 0' }], {
        duration: isReduced ? 150 : 180,
        easing,
    });
}

// React has taken the row out but the node is whole: it goes back in over the list, inert and unnamed, and fades.
function fadeOut(container: HTMLElement, row: Row, isReduced: boolean) {
    const ghost = row.node;

    ghost.inert = true;
    ghost.setAttribute('aria-hidden', 'true');
    ghost.removeAttribute('data-row-key');

    for (const named of ghost.querySelectorAll('[id]'))
        named.removeAttribute('id');

    Object.assign(ghost.style, { position: 'absolute', top: `${row.top}px`, left: `${row.left}px`, width: `${row.width}px`, margin: '0', pointerEvents: 'none', listStyle: 'none' });
    container.append(ghost);
    ghost
        .animate(isReduced ? [{ opacity: 1 }, { opacity: 0 }] : [{ opacity: 1, scale: '1' }, { opacity: 0, scale: '0.98' }], { duration: 140, easing: tokenEasing('out'), fill: 'forwards' })
        .finished.then(
            () => ghost.remove(),
            () => ghost.remove(),
        );
}
