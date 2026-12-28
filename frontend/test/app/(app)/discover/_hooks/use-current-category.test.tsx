// Which category is being read: the one on the line in the middle of the screen, the first and the last near the page's ends,
// and the one jumped to until the reader scrolls on.

import { withDom } from '../../../../helpers/dom';
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { useEffect, useRef } from 'react';
import { useCurrentCategory } from '../../../../../src/app/(app)/discover/_hooks/use-current-category';
import { DiscoverStoreProvider, useDiscoverStore } from '../../../../../src/features/discover/discover-store';
import { restoreGlobals, setGlobal } from '../../../../helpers/globals';
import { FakeIntersectionObserver, resetIntersections } from '../../../../helpers/intersection-observer';

withDom();

let store: ReturnType<typeof useDiscoverStore>;

beforeEach(() => {
    setGlobal('IntersectionObserver', FakeIntersectionObserver);
    setGlobal('scrollY', 0);
});

afterEach(() => {
    resetIntersections();
    restoreGlobals();
});

function Moods() {
    const ref = useRef<HTMLDivElement>(null);

    const own = useDiscoverStore();

    useEffect(() => {
        store = own;
    });

    useCurrentCategory(ref);

    return (
        <div ref={ref}>
            <h2 className="discover-opener">Feed Me</h2>
            {['food', 'science', 'design', 'travel'].map((id) => <section key={id} id={id} className="discover-panel" />)}
            <div className="discover-end">The end</div>
        </div>
    );
}

// `top`: where each panel's top is, for the rows.
function show(tops: Record<string, number> = {}) {
    render(<DiscoverStoreProvider><Moods /></DiscoverStoreProvider>);

    for (const panel of document.querySelectorAll('.discover-panel'))
        panel.getBoundingClientRect = () => ({ top: tops[panel.id] ?? 0 }) as DOMRect;
}

// The observer that watches `selector`, told that it came in or went out.
function cross(selector: string, isIntersecting: boolean) {
    const target = document.querySelector(selector)!;
    const observer = FakeIntersectionObserver.made.find((entry) => entry.targets.includes(target))!;

    act(() => observer.callback([{ target, isIntersecting } as unknown as IntersectionObserverEntry], observer as unknown as IntersectionObserver));
}

function scrollTo(y: number) {
    setGlobal('scrollY', y);
    act(() => void window.dispatchEvent(new Event('scroll')));
}

const current = () => store.getState().current;

describe('useCurrentCategory', () => {
    test('watches a line in the middle of the screen', () => {
        show();

        const line = FakeIntersectionObserver.made.find((entry) => entry.targets.includes(document.getElementById('science')!));

        expect(line?.options?.rootMargin).toBe('-50% 0px');
        expect(line?.targets.length).toBe(4);
    });

    test('marks the category on the line, and keeps it between two', () => {
        show();
        cross('#science', true);
        expect(current()).toEqual(['science']);

        cross('#science', false);
        expect(current()).toEqual(['science']);

        cross('#design', true);
        cross('#travel', true);
        expect(current()).toEqual(['design', 'travel']);
        expect(store.getState().pressed).toEqual(['science', 'design', 'travel']);
    });

    test('marks the first at the top of the page and the last row at its end, whatever is on the line', () => {
        show({ design: 700, travel: 700 });
        cross('#science', true);
        cross('.discover-opener', true);
        expect(current()).toEqual(['food']);

        cross('.discover-opener', false);
        expect(current()).toEqual(['science']);

        cross('.discover-end', true);
        expect(current()).toEqual(['design', 'travel']);
    });

    // Observers answer in the order they were made.
    test('the page\'s ends are asked before the line, so a page at its top never marks another category first', () => {
        show();

        expect(FakeIntersectionObserver.made[0]?.targets.map((target) => target.className)).toEqual(['discover-opener', 'discover-end']);
    });

    test('a jump keeps its mark until the reader has scrolled on', () => {
        show();
        act(() => store.getState().actions.hold(['design'], 0));
        cross('#science', true);
        scrollTo(60);
        expect(current()).toEqual(['design']);

        scrollTo(90);
        expect(current()).toEqual(['science']);
    });
});
