// How the front page opens after Follow: the small one grows into it only where both can be seen and motion is wanted, the
// welcome stays until the page is whole, and a press ends the motion.

import { afterEach, beforeEach, describe, expect, mock, spyOn, test, type Mock } from 'bun:test';
import { endOpening, FRONT_PAGE_GROWS, isGrowing, letReaderGoFirst, openFrontPage, welcomeHold } from '../../../src/features/welcome/front-page-opening';
import { DEVICE_REDUCES_MOTION } from '../../../src/lib/preferences/reduced-motion';
import { restoreGlobals, setGlobal } from '../../helpers/globals';
import { resetMedia, setMedia } from '../../helpers/media';

const WIDE = '(width >= 60rem)';

beforeEach(() => {
    setGlobal('CSS', { supports: () => true });
    setMedia(WIDE, true);
    setMedia(DEVICE_REDUCES_MOTION, false);
});

afterEach(() => {
    endOpening();
    restoreGlobals();
    resetMedia();
    delete document.documentElement.dataset.motion;
});

describe('openFrontPage', () => {
    test('grows beside the moods, and holds the welcome until it is over', () => {
        expect(welcomeHold()).toBeNull();
        expect(openFrontPage()).toEqual([FRONT_PAGE_GROWS]);
        expect(isGrowing()).toBe(true);
        expect(welcomeHold()).toBeInstanceOf(Promise);

        endOpening();

        expect(isGrowing()).toBe(false);
        expect(welcomeHold()).toBeNull();
    });

    test.each<[string, () => void]>([
        ['below 960 px', () => setMedia(WIDE, false)],
        ['when the device asks for less motion', () => setMedia(DEVICE_REDUCES_MOTION, true)],
        ['when the app\'s own setting does', () => void (document.documentElement.dataset.motion = 'reduce')],
        ['in a browser that can\'t', () => setGlobal('CSS', { supports: () => false })],
    ])('%s nothing grows, but the welcome is still held', (_when, change) => {
        change();

        expect(openFrontPage()).toEqual([]);
        expect(isGrowing()).toBe(false);
        expect(welcomeHold()).toBeInstanceOf(Promise);
    });
});

describe('letReaderGoFirst', () => {
    const finished: string[] = [];
    let animations: Mock<typeof document.documentElement.getAnimations>;

    beforeEach(() => {
        finished.length = 0;
        document.documentElement.getAnimations ??= () => [];
        animations = spyOn(document.documentElement, 'getAnimations').mockImplementation(() => ['::view-transition-group(front-page)', null].map((pseudoElement) =>
            ({ effect: { pseudoElement }, finish: () => finished.push(String(pseudoElement)) }) as unknown as Animation));
    });

    afterEach(() => animations.mockRestore());

    test.each(['pointerdown', 'keydown', 'wheel'])('a %s ends the transition\'s animations and no others, once', (type) => {
        letReaderGoFirst();
        window.dispatchEvent(new Event(type));
        window.dispatchEvent(new Event(type));

        expect(finished).toEqual(['::view-transition-group(front-page)']);
    });

    test('a press on the transition\'s picture reaches what lies under it, and only that one', () => {
        const button = document.createElement('button');
        const under = spyOn(document, 'elementFromPoint').mockImplementation(() => button);
        const pressed = mock((event: MouseEvent) => event.clientX);

        button.addEventListener('click', pressed);
        letReaderGoFirst();
        window.dispatchEvent(new MouseEvent('pointerdown', { clientX: 60 }));
        document.documentElement.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 60 }));
        document.documentElement.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 60 }));

        expect(pressed.mock.results.map((result) => result.value)).toEqual([60]);
        under.mockRestore();
    });

    test('a drag that ends on a headline opens nothing', () => {
        const link = document.createElement('a');
        const under = spyOn(document, 'elementFromPoint').mockImplementation(() => link);
        const pressed = mock(() => {});

        link.addEventListener('click', pressed);
        letReaderGoFirst();
        window.dispatchEvent(new MouseEvent('pointerdown', { clientX: 60, clientY: 400 }));
        document.documentElement.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 60, clientY: 200 }));

        expect(pressed).not.toHaveBeenCalled();
        under.mockRestore();
    });

    test('listens no longer than the transition lasts', () => {
        letReaderGoFirst()();
        window.dispatchEvent(new Event('keydown'));

        expect(finished).toEqual([]);
    });
});
