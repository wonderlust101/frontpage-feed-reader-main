// The bar slides in once the top of the page has scrolled away, and out again on the way back.

import { withDom } from '../../../helpers/dom';
import { restoreGlobals, setGlobal } from '../../../helpers/globals';
import { FakeIntersectionObserver, intersect, resetIntersections } from '../../../helpers/intersection-observer';
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { StickyBar } from '../../../../src/app/(marketing)/_components/sticky-bar';

withDom();

beforeEach(() => setGlobal('IntersectionObserver', FakeIntersectionObserver));

afterEach(() => {
    restoreGlobals();
    resetIntersections();
});

function renderBar() {
    const { container, unmount } = render(<StickyBar>Frontpage</StickyBar>);

    return { bar: container.querySelector<HTMLElement>('.landing-sticky')!, unmount };
}

describe('StickyBar', () => {
    test('shows while the top of the page is out of sight, and only then', () => {
        const { bar } = renderBar();

        act(() => intersect(true, 0));
        expect(bar.dataset.shown).toBeUndefined();

        act(() => intersect(false, -400));
        expect(bar.dataset.shown).toBe('true');

        act(() => intersect(true, -100));
        expect(bar.dataset.shown).toBeUndefined();
    });

    test('stops watching when the page is left', () => {
        const { unmount } = renderBar();

        unmount();

        expect(FakeIntersectionObserver.made.every((observer) => !observer.isConnected)).toBe(true);
    });
});
