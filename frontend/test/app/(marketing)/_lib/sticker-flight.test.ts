// The stickers' flight: its own clock, which no scrolling can rush, and where a sticker is at each moment of it.

import { describe, expect, test } from 'bun:test';
import type { PlacedPiece } from '../../../../src/app/(marketing)/_lib/desk-layout';
import { advance, FLIGHT, poseOf, type FlightInput } from '../../../../src/app/(marketing)/_lib/sticker-flight';

const FRAME = 1 / 60;
const IDLE = { progress: 0, push: 0, isDone: false };
// The page fills the screen, and the wheel rests.
const THERE: FlightInput = { past: 0, holdsAt: 900, startsWithin: 250, landedShare: 0.45, isPushing: false, isWaitedFor: false };

function fly(input: FlightInput, seconds: number, from = IDLE, frame = FRAME) {
    let flight = from;

    for (let time = 0; time < seconds - 1e-9; time += frame)
        flight = advance(flight, input, frame);

    return flight;
}

function secondsToLand(input: FlightInput) {
    let flight = IDLE;
    let seconds = 0;

    while (!flight.isDone && seconds < 10) {
        flight = advance(flight, input, FRAME);
        seconds += FRAME;
    }

    return seconds;
}

describe('advance', () => {
    test('takes its time however far someone jumps, and a little less if they keep pushing', () => {
        expect(secondsToLand(THERE)).toBeWithin(3.4, 4.1);
        expect(secondsToLand({ ...THERE, past: 9000 })).toBeWithin(3.4, 4.1);
        expect(secondsToLand({ ...THERE, past: 400, isPushing: true })).toBeWithin(2.4, 3.2);
    });

    test('follows the scroll on the way there', () => {
        const halfway = { ...THERE, past: -450 };

        expect(fly(halfway, 3).progress).toBeCloseTo(0.5 * 0.45, 2);
        expect(fly(halfway, 3).isDone).toBe(false);
    });

    test('plays to the end where it is for someone who has stopped to look, in the same time', () => {
        expect(secondsToLand({ ...THERE, past: -450, isWaitedFor: true })).toBeWithin(3.4, 4.1);
    });

    test('runs backwards when someone scrolls back up', () => {
        const away = fly(THERE, 1.5);

        expect(fly({ ...THERE, past: -900 }, 1, away).progress).toBeLessThan(0.01);
    });

    test('stays done', () => {
        const done = { progress: 1, push: 0, isDone: true };

        expect(advance(done, { ...THERE, past: -900 }, FRAME)).toEqual(done);
    });

    test('lands in the same place on a slow screen', () => {
        expect(fly(THERE, 1, IDLE, 0.2).progress).toBeCloseTo(fly(THERE, 1).progress, 1);
    });
});

const NEAR: PlacedPiece = {
    index: 0, kind: 'tab', side: -1, width: 100, height: 30, home: { x: 120, y: 300, scale: 1.1, tilt: 5 }, slot: { x: 700, y: 1500, scale: 1 }, lane: null, turnsAt: 0.9, leavesAt: 0.06, slidesFrom: null,
};
const FAR: PlacedPiece = { ...NEAR, index: 1, leavesAt: 0.5, slidesFrom: 590 };

describe('poseOf', () => {
    test('starts in its corner', () => {
        expect(poseOf(NEAR, 0, NEAR.home.y)).toEqual({ x: 120, y: 300, tilt: 5, scale: 1.1, opacity: 1 });
        expect(poseOf(FAR, 0, FAR.home.y)).toEqual({ x: 120, y: 300, tilt: 5, scale: 1.1, opacity: 1 });
    });

    test('lines up straight in its slot before it becomes the page', () => {
        for (const piece of [NEAR, FAR])
            expect(poseOf(piece, 0.8, piece.home.y)).toMatchObject({ x: 700, y: 1500, tilt: 0, scale: 1, opacity: 1 });
    });

    test('is gone at the end', () => {
        expect(poseOf(NEAR, 1, NEAR.home.y).opacity).toBe(0);
        expect(poseOf(FAR, 1, FAR.home.y).opacity).toBe(0);
    });

    test('goes down beside the title, not across it, when told to', () => {
        const beside = poseOf({ ...NEAR, lane: 40, turnsAt: 0.8 }, 0.06 + FLIGHT.move * 0.6, NEAR.home.y);

        expect(beside.x).toBeLessThan(NEAR.home.x);
        expect(beside.y).toBeGreaterThan(NEAR.home.y);
    });
});
