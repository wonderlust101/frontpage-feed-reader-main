// useSeenOnce: false until the element comes half into view, then true for good, and it stops watching.

import { withDom } from '../../../helpers/dom';
import { restoreGlobals, setGlobal } from '../../../helpers/globals';
import { FakeIntersectionObserver, intersect, resetIntersections } from '../../../helpers/intersection-observer';
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { useSeenOnce } from '../../../../src/app/(marketing)/_hooks/use-seen-once';

withDom();

beforeEach(() => setGlobal('IntersectionObserver', FakeIntersectionObserver));

afterEach(() => {
    restoreGlobals();
    resetIntersections();
});

function Probe() {
    const { ref, seen } = useSeenOnce<HTMLDivElement>();

    return <div ref={ref}>{seen ? 'seen' : 'not yet'}</div>;
}

describe('useSeenOnce', () => {
    test('watches for the element half in view', () => {
        render(<Probe />);

        expect(FakeIntersectionObserver.made[0]?.options?.threshold).toBe(0.5);
        expect(screen.getByText('not yet')).toBeTruthy();
    });

    test('stays false while the element is out of view', () => {
        render(<Probe />);
        act(() => intersect(false));

        expect(screen.getByText('not yet')).toBeTruthy();
        expect(FakeIntersectionObserver.made[0]?.isConnected).toBe(true);
    });

    test('turns true once in view, and stops watching', () => {
        render(<Probe />);
        act(() => intersect(true));

        expect(screen.getByText('seen')).toBeTruthy();
        expect(FakeIntersectionObserver.made[0]?.isConnected).toBe(false);
    });

    test('stops watching when unmounted', () => {
        const { unmount } = render(<Probe />);

        unmount();

        expect(FakeIntersectionObserver.made[0]?.isConnected).toBe(false);
    });
});
