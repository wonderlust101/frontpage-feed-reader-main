// isMotionReduced: the reader's Motion setting or the device's reduced-motion setting turns motion off.

import { afterEach, describe, expect, test } from 'bun:test';
import { isMotionReduced } from '../../../src/lib/preferences/reduced-motion';
import { resetMedia, setMedia } from '../../helpers/media';

afterEach(() => {
    delete document.documentElement.dataset.motion;
    resetMedia();
});

describe('isMotionReduced', () => {
    test('true when <html data-motion="reduce">', () => {
        document.documentElement.dataset.motion = 'reduce';

        expect(isMotionReduced()).toBe(true);
    });

    test('true when the OS asks (setMedia)', () => {
        setMedia('(prefers-reduced-motion: reduce)', true);

        expect(isMotionReduced()).toBe(true);
    });

    test('false when neither', () => {
        setMedia('(prefers-reduced-motion: reduce)', false);

        expect(isMotionReduced()).toBe(false);
    });
});
