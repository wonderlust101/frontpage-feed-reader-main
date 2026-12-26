// The stickers' flight from the hero's corners onto the sample page: its clock, and where each sticker is at a moment of
// it. Scrolling leads them to the page; from there the rest plays by itself, at a speed no wheel can rush.

import type { PlacedPiece } from './desk-layout';
import { clamp, mix, soft } from './easing';

export interface Flight {
    // 0 in the corners, 1 when they have become the page.
    progress: number;
    // How much someone is pushing on, 0 to 1, which hurries it a little.
    push: number;
    isDone: boolean;
}

export interface FlightInput {
    // How far the page is scrolled past the place where it holds; negative on the way there.
    past: number;
    holdsAt: number;
    // This close to that place the rest starts to play.
    startsWithin: number;
    // How far the scroll alone takes the flight.
    landedShare: number;
    isPushing: boolean;
    // Someone has stopped with some of the page in sight: it all plays, wherever that is.
    isWaitedFor: boolean;
}

export interface Pose {
    x: number;
    y: number;
    tilt: number;
    scale: number;
    opacity: number;
}

// Shares of the flight: a sticker's own journey, a side entrance, and when all are lined up.
export const FLIGHT = { move: 0.4, slide: 0.16, linedUp: 0.74 };

// Seconds for the whole flight, the same while someone pushes on, and for all of it backwards.
const PLAY = 3.4;
const HURRIED = 2.4;
const BACKWARDS = 0.4;
// Close enough to the end to be there.
const LANDED = 0.9985;

export function advance(flight: Flight, input: FlightInput, seconds: number): Flight {
    if (flight.isDone)
        return flight;

    const goal = input.isWaitedFor || input.past >= -input.startsWithin ? 1 : clamp((input.past + input.holdsAt) / input.holdsAt) * input.landedShare;
    const push = flight.push + (Number(input.isPushing) - flight.push) * (1 - Math.exp(-seconds * 4));
    const eased = (goal - flight.progress) * (1 - Math.exp(-seconds * (goal < flight.progress ? 20 : 9)));
    const progress = flight.progress + clamp(eased, -seconds / BACKWARDS, seconds / mix(PLAY, HURRIED, push));

    return progress > LANDED && goal === 1 ? { progress: 1, push, isDone: true } : { progress, push, isDone: false };
}

// `startsAt` is where its way down begins: its corner, or just above the screen once that has scrolled away.
export function poseOf(piece: PlacedPiece, progress: number, startsAt: number): Pose {
    const { home, slot, lane, turnsAt, leavesAt, slidesFrom } = piece;
    const share = clamp((progress - leavesAt) / (slidesFrom === null ? FLIGHT.move : FLIGHT.slide));
    // Lined up, they shrink a touch and fade into the page.
    const gone = soft((progress - 0.88) / 0.07);
    const shrunk = mix(1, 0.97, gone);

    if (slidesFrom !== null && progress >= leavesAt) {
        const x = mix(slidesFrom, slot.x, 1 - (1 - share) ** 3);

        return { x, y: slot.y, tilt: 0, scale: slot.scale * shrunk, opacity: clamp(share * 2.5) * (1 - gone) };
    }

    const settling = soft((share - 0.3) / 0.7);

    return {
        // Down first, then in; or out to its lane, down beside the title, and in from there.
        x: lane === null ? mix(home.x, slot.x, settling) : mix(mix(home.x, lane, soft(share / 0.34)), slot.x, soft((share - turnsAt) / (1 - turnsAt))),
        y: mix(startsAt, slot.y, lane === null ? soft(share / 0.9) : soft((share - 0.2) / 0.8)),
        tilt: home.tilt * (1 - soft(share / 0.85)),
        scale: mix(home.scale, slot.scale, settling) * shrunk,
        opacity: slidesFrom === null ? 1 - gone : clamp((leavesAt - 0.01 - progress) / 0.05),
    };
}
