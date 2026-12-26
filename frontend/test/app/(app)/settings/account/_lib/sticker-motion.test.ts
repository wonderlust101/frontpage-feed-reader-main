// The stickers' motion: the approved timings, only transform and opacity, and a plain fade when motion is reduced.

import { withDom } from '../../../../../helpers/dom';
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { peelOff, pressOn } from '../../../../../../src/app/(app)/settings/account/_lib/sticker-motion';

withDom();

let played: { keyframes: unknown; timing: KeyframeAnimationOptions }[] = [];
const originalAnimate = HTMLElement.prototype.animate;

beforeEach(() => {
    played = [];
    HTMLElement.prototype.animate = function (keyframes: unknown, timing: KeyframeAnimationOptions) {
        played.push({ keyframes, timing });
    } as unknown as HTMLElement['animate'];
});

afterEach(() => {
    HTMLElement.prototype.animate = originalAnimate;
    delete document.documentElement.dataset.motion;
});

test('the old one lifts off in 300ms; the new one starts 140ms in and takes 420ms', () => {
    peelOff(document.createElement('span'));
    pressOn(document.createElement('span'));

    expect(played.map(({ timing }) => [timing.duration, timing.delay ?? 0])).toEqual([[300, 0], [420, 140]]);

    const moved = new Set(played.flatMap(({ keyframes }) => (keyframes as Keyframe[]).flatMap(Object.keys)));

    moved.delete('offset');
    expect([...moved].sort()).toEqual(['opacity', 'transform']);
});

test('a list of stickers peels one after another: each waits its turn, still in place', () => {
    peelOff(document.createElement('span'), 120);
    document.documentElement.dataset.motion = 'reduce';
    peelOff(document.createElement('span'), 120);

    expect(played.map(({ timing }) => [timing.delay, timing.fill])).toEqual([[120, 'backwards'], [undefined, undefined]]);
});

test('with motion reduced both only fade, together, in 150ms', () => {
    document.documentElement.dataset.motion = 'reduce';
    peelOff(document.createElement('span'));
    pressOn(document.createElement('span'));

    expect(played.map(({ keyframes }) => keyframes)).toEqual([{ opacity: [1, 0] }, { opacity: [0, 1] }]);
    expect(played.map(({ timing }) => [timing.duration, timing.delay ?? 0])).toEqual([[150, 0], [150, 0]]);
});
