// useSeenOnce: waits until the element comes half into view, then never again, and stops watching.

import { withDom } from '../../../helpers/dom';
import { restoreGlobals, setGlobal } from '../../../helpers/globals';
import { FakeIntersectionObserver, intersect, resetIntersections } from '../../../helpers/intersection-observer';
import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { renderToString } from 'react-dom/server';
import { useSeenOnce } from '../../../../src/app/(marketing)/_hooks/use-seen-once';

withDom();

beforeEach(() => setGlobal('IntersectionObserver', FakeIntersectionObserver));

afterEach(() => {
    restoreGlobals();
    resetIntersections();
});

function Probe() {
    const { ref, isWaiting } = useSeenOnce<HTMLDivElement>();

    return <div ref={ref}>{isWaiting ? 'not yet' : 'seen'}</div>;
}

describe('useSeenOnce', () => {
    test('nothing waits on the server, so nothing is hidden without a script', () => {
        expect(renderToString(<Probe />)).toContain('seen');
    });

    test('watches for the element half in view', () => {
        render(<Probe />);

        expect(FakeIntersectionObserver.made[0]?.options?.threshold).toBe(0.5);
        expect(screen.getByText('not yet')).toBeTruthy();
    });

    test('waits while the element is out of view', () => {
        render(<Probe />);
        act(() => intersect(false));

        expect(screen.getByText('not yet')).toBeTruthy();
        expect(FakeIntersectionObserver.made[0]?.isConnected).toBe(true);
    });

    test('is over once in view, and stops watching', () => {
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
