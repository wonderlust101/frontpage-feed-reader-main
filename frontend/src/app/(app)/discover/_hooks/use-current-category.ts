'use client';

// Which category is being read: the one a line in the middle of the screen crosses, or two in one row. Near the page's ends,
// where the first and the last can't reach the middle, they get their turn. After a jump its goal keeps the mark for a while.

import { useEffect, type RefObject } from 'react';
import { useDiscoverStore } from '@/features/discover/discover-store';
import { rowOf } from '../_lib/jump-to-category';

// A jump's goal keeps its mark until the reader has really scrolled on: the first touch of the wheel must not hand it on.
const LET_GO_PX = 80;

// The header covers this much of the top.
const IN_SIGHT = { rootMargin: '-64px 0px 0px' };

export function useCurrentCategory(moodsRef: RefObject<HTMLElement | null>) {
    const store = useDiscoverStore();

    useEffect(() => {
        const moods = moodsRef.current;
        const panels = [...(moods?.querySelectorAll<HTMLElement>('.discover-panel') ?? [])];
        const [first] = panels;
        const last = panels.at(-1);

        if (!moods || !first || !last)
            return;

        const { actions } = store.getState();
        const crossed = new Set<Element>();
        const inSight = new Set<Element>();
        const start = moods.querySelector('.discover-opener');
        const end = moods.querySelector('.discover-end');

        function mark() {
            if (store.getState().heldAt !== null)
                return;

            const ids = idsNow();

            // Between two categories the last one keeps its mark.
            if (ids.length > 0)
                actions.read(ids);
        }

        function idsNow(): string[] {
            if (start && inSight.has(start))
                return [first!.id];

            if (end && inSight.has(end))
                return rowOf(last!).sort((a, b) => orderOf(a) - orderOf(b));

            return panels.filter((panel) => crossed.has(panel)).map((panel) => panel.id);
        }

        const orderOf = (id: string) => panels.findIndex((panel) => panel.id === id);

        function follow(found: Set<Element>, options: IntersectionObserverInit): IntersectionObserver {
            return new IntersectionObserver((entries) => {
                for (const { target, isIntersecting } of entries) {
                    if (isIntersecting)
                        found.add(target);
                    else
                        found.delete(target);
                }

                mark();
            }, options);
        }

        // The ends answer first, or a page at its top would mark what is on the line before the first category.
        const ends = follow(inSight, IN_SIGHT);
        const line = follow(crossed, { rootMargin: '-50% 0px' });

        panels.forEach((panel) => line.observe(panel));
        [start, end].forEach((edge) => edge && ends.observe(edge));

        // Only how far the window went, never where anything is: that is the observers' work.
        function onScroll() {
            const { heldAt } = store.getState();

            if (heldAt === null || Math.abs(window.scrollY - heldAt) <= LET_GO_PX)
                return;

            actions.letGo();
            mark();
        }

        window.addEventListener('scroll', onScroll, { passive: true });

        return () => {
            line.disconnect();
            ends.disconnect();
            window.removeEventListener('scroll', onScroll);
            actions.letGo();
        };
    }, [store, moodsRef]);
}
