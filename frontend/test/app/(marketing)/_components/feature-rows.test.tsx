// The rows' catch: room to hold a row is given only where holding feels right, and all of it goes when the page does.

import { withDom } from '../../../helpers/dom';
import { resetMedia, setMedia } from '../../../helpers/media';
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, spyOn, test, type Mock } from 'bun:test';
import { FeatureRows } from '../../../../src/app/(marketing)/_components/feature-rows';
import { FITS, TOUCH } from '../../../../src/app/(marketing)/_hooks/use-row-catch';
import { scrollRestored } from '../../../../src/app/(marketing)/_lib/scroll-restored';
import { PUSH_PX } from '../../../../src/app/(marketing)/_lib/row-catch';
import { DEVICE_REDUCES_MOTION } from '../../../../src/lib/preferences/reduced-motion';

withDom();

let rect: Mock<() => DOMRect>;

beforeEach(() => {
    setMedia(FITS, true);
    setMedia(TOUCH, false);
    rect = spyOn(Element.prototype, 'getBoundingClientRect') as unknown as Mock<() => DOMRect>;
    rect.mockImplementation(() => ({ top: window.innerHeight * 2 }) as DOMRect);
});

afterEach(() => {
    rect.mockRestore();
    delete document.documentElement.dataset.motion;
    resetMedia();
});

async function renderRows() {
    const { container, unmount } = render(
        <FeatureRows>
            {['one', 'two'].map((name) => (
                <div key={name} className="cell">
                    <div>{name}</div>
                </div>
            ))}
        </FeatureRows>,
    );

    // Two frames, for the browser to put a revisited page back (scroll-restored.ts).
    await act(async () => void (await scrollRestored()));

    const cells = [...container.querySelectorAll<HTMLElement>('.cell')];

    return { heights: () => cells.map((cell) => cell.style.height), unmount };
}

const ROOM = `${PUSH_PX}px`;

describe('FeatureRows', () => {
    test('gives each row still below the screen room to be held', async () => {
        expect((await renderRows()).heights()).toEqual([ROOM, ROOM]);
    });

    test('gives it to the row that comes next alone, so the page is hardly longer than it is, and to the one after in its turn', async () => {
        const tops: Record<string, number> = { one: 1.5, two: 2.5 };

        rect.mockImplementation(function (this: Element) {
            return { top: window.innerHeight * (tops[this.textContent] ?? 0) } as DOMRect;
        } as () => DOMRect);

        const { heights } = await renderRows();

        expect(heights()).toEqual([ROOM, '']);

        tops.two = 1.9;
        await act(async () => {
            window.dispatchEvent(new Event('scroll'));
            await new Promise((resolve) => requestAnimationFrame(resolve));
        });
        expect(heights()).toEqual([ROOM, ROOM]);
    });

    test('gives none on the way to the end, where a longer page would be in the way', async () => {
        const { heights } = await renderRows();

        await act(async () => {
            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'End' }));
            window.dispatchEvent(new Event('scroll'));
            await new Promise((resolve) => requestAnimationFrame(resolve));
        });
        expect(heights()).toEqual(['', '']);
    });

    test('leaves a row already on the screen alone, so a reload keeps the reader’s place', async () => {
        rect.mockImplementation(() => ({ top: 0 }) as DOMRect);

        expect((await renderRows()).heights()).toEqual(['', '']);
    });

    for (const [where, change] of [
        ['on a small or upright screen', () => setMedia(FITS, false)],
        ['under a finger', () => setMedia(TOUCH, true)],
        ['when the device asks for less motion', () => setMedia(DEVICE_REDUCES_MOTION, true)],
    ] as const) {
        test(`never holds ${where}`, async () => {
            change();
            expect((await renderRows()).heights()).toEqual(['', '']);
        });

        test(`stops holding ${where}, also when that comes later`, async () => {
            const { heights } = await renderRows();

            act(change);
            expect(heights()).toEqual(['', '']);
        });
    }

    test('takes all of it back when the page is left', async () => {
        const { heights, unmount } = await renderRows();

        unmount();
        expect(heights()).toEqual(['', '']);
    });
});
