// The stickers in the air between the welcome's pages: copies fly while the real ones wait unseen, and nothing is left behind.

import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { flyMoods, landMoods, moodPlaces } from '../../../src/features/welcome/mood-flight';
import { DEVICE_REDUCES_MOTION } from '../../../src/lib/preferences/reduced-motion';
import { resetMedia, setMedia } from '../../helpers/media';

const MOODS = ['feed-me', 'teach-me'];

// A page with these moods' stickers; happy-dom lays nothing out, so each is given a width.
function pageWith(moods: string[]): HTMLElement {
    const page = document.createElement('section');

    for (const mood of moods) {
        const sticker = document.createElement('span');

        sticker.dataset.flies = mood;
        Object.defineProperty(sticker, 'offsetWidth', { value: 40 });
        page.append(sticker);
    }

    document.body.append(page);

    return page;
}

const inAir = () => document.querySelectorAll('.mood-sticker-flying').length;

const unseen = (page: HTMLElement) => [...page.querySelectorAll<HTMLElement>('[data-flies]')].map((sticker) => sticker.style.opacity === '0');

let photos: HTMLElement;
let strip: HTMLElement;

beforeEach(() => {
    photos = pageWith(MOODS);
    strip = pageWith([...MOODS, 'get-nerdy']);
});

afterEach(() => {
    landMoods();
    document.body.replaceChildren();
    resetMedia();
});

describe('flyMoods', () => {
    test('a copy flies for every sticker both pages have, and the real one waits unseen', () => {
        flyMoods(moodPlaces(photos), strip, true);

        expect(inAir()).toBe(2);
        expect(unseen(strip)).toEqual([true, true, false]);
    });

    test('with reduced motion nothing flies', () => {
        setMedia(DEVICE_REDUCES_MOTION, true);
        flyMoods(moodPlaces(photos), strip, true);

        expect(inAir()).toBe(0);
        expect(unseen(strip)).toEqual([false, false, false]);
    });

    test('turning back halfway, or scrolling, lands them all at once', () => {
        flyMoods(moodPlaces(photos), strip, true);
        moodPlaces(strip);

        expect(inAir()).toBe(0);
        expect(unseen(strip)).toEqual([false, false, false]);

        flyMoods(moodPlaces(photos), strip, true);
        window.dispatchEvent(new Event('wheel'));

        expect(inAir()).toBe(0);
        expect(unseen(strip)).toEqual([false, false, false]);
    });
});
