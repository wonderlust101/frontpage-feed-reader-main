// A row's scene: it waits below the screen, plays its steps once when someone gets to it, and rests as the still picture.
// Whatever interrupts it leads to the same place.

import { withDom } from '../../../helpers/dom';
import { restoreGlobals, setGlobal } from '../../../helpers/globals';
import { FakeIntersectionObserver, intersect, resetIntersections } from '../../../helpers/intersection-observer';
import { resetMedia, setMedia } from '../../../helpers/media';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, jest, spyOn, test, type Mock } from 'bun:test';
import { renderToString } from 'react-dom/server';
import { useScene } from '../../../../src/app/(marketing)/_hooks/use-scene';
import { DEVICE_REDUCES_MOTION } from '../../../../src/lib/preferences/reduced-motion';

withDom();

const CUES = [0, 500, 1200, 2000];

let rect: Mock<() => DOMRect>;

beforeEach(() => {
    setGlobal('IntersectionObserver', FakeIntersectionObserver);
    jest.useFakeTimers();
    rect = spyOn(Element.prototype, 'getBoundingClientRect') as unknown as Mock<() => DOMRect>;
    placeRow(window.innerHeight * 2);
});

afterEach(() => {
    jest.useRealTimers();
    rect.mockRestore();
    delete document.documentElement.dataset.motion;
    restoreGlobals();
    resetIntersections();
    resetMedia();
});

function placeRow(top: number) {
    rect.mockImplementation(() => ({ top }) as DOMRect);
}

function Probe() {
    const { ref, step } = useScene<HTMLDivElement>(CUES);

    return (
        <div className="landing-feature">
            <div ref={ref}>{step ?? 'still'}</div>
        </div>
    );
}

const wait = (ms: number) => act(() => jest.advanceTimersByTime(ms));
const reach = () => act(() => intersect());

describe('useScene', () => {
    test('is the still picture on the server', () => {
        expect(renderToString(<Probe />)).toContain('still');
    });

    test('waits below the screen, plays each step at its time, then rests for good', () => {
        render(<Probe />);
        wait(5000);
        expect(screen.getByText('0')).toBeTruthy();

        reach();
        wait(450);
        expect(screen.getByText('1')).toBeTruthy();
        wait(100);
        expect(screen.getByText('2')).toBeTruthy();
        wait(700);
        expect(screen.getByText('3')).toBeTruthy();
        wait(700);
        expect(screen.getByText('3')).toBeTruthy();
        wait(100);
        expect(screen.getByText('still')).toBeTruthy();

        reach();
        wait(5000);
        expect(screen.getByText('still')).toBeTruthy();
    });

    test('starts when a third of the screen is covered, from either side', () => {
        render(<Probe />);

        expect(FakeIntersectionObserver.made[0]?.options?.rootMargin).toBe('-33.33% 0px');
    });

    test('never plays in front of someone already looking at it', () => {
        placeRow(window.innerHeight * 0.5);
        render(<Probe />);

        expect(screen.getByText('still')).toBeTruthy();
        expect(FakeIntersectionObserver.made).toHaveLength(0);
    });

    for (const [who, reduce] of [
        ['the reader’s own setting', () => document.documentElement.setAttribute('data-motion', 'reduce')],
        ['the device', () => setMedia(DEVICE_REDUCES_MOTION, true)],
    ] as const) {
        test(`never plays when ${who} asks for less motion`, () => {
            reduce();
            render(<Probe />);

            expect(screen.getByText('still')).toBeTruthy();
        });

        test(`rests at once when ${who} asks for it halfway`, async () => {
            render(<Probe />);
            reach();
            wait(600);
            expect(screen.getByText('2')).toBeTruthy();

            await act(async () => {
                reduce();
            });
            expect(screen.getByText('still')).toBeTruthy();
        });
    }

    test('rests when the window’s width changes, and not when a phone’s bars slide away', () => {
        const page = document.documentElement;

        Object.defineProperty(page, 'clientWidth', { value: 1440, configurable: true });
        render(<Probe />);
        fireEvent(window, new Event('resize'));
        expect(screen.getByText('0')).toBeTruthy();

        Object.defineProperty(page, 'clientWidth', { value: 1200, configurable: true });
        fireEvent(window, new Event('resize'));
        expect(screen.getByText('still')).toBeTruthy();
        Reflect.deleteProperty(page, 'clientWidth');
    });

    test('prints as the still picture', () => {
        render(<Probe />);
        fireEvent(window, new Event('beforeprint'));

        expect(screen.getByText('still')).toBeTruthy();
    });

    test('leaves no timer behind when the page is left', () => {
        const { unmount } = render(<Probe />);

        reach();
        unmount();
        // Past React's own, which run at once, and before the first cue after the start.
        jest.advanceTimersByTime(10);

        expect(jest.getTimerCount()).toBe(0);
        expect(FakeIntersectionObserver.made.every((observer) => !observer.isConnected)).toBe(true);
    });
});
