// Pins as plain data: one ordered list across categories and feeds, lowest position first. A pin is a { type, id }
// pair, a feed pinned by its subscription id, as POST /api/pins takes it.

import { MAX_PINS, type PinTarget } from '@frontpage/shared';
import type { RequestFailure } from '@/lib/api/browser';

// A category or feed and its place among the pins; null when it isn't pinned.
export interface PinEntry extends PinTarget { pinPosition: number | null }

// A category or subscription as the lists hold it, for the part pins need.
interface Pinnable { id: string; pinPosition: number | null }

const MESSAGES: Partial<Record<string, string>> = {
    pin_limit_reached: `Pinned is full at ${MAX_PINS}. Unpin one to make room.`,
    not_found: 'Looks like one of them was deleted in another tab.',
    pins_changed: "Your pins changed in another tab. We've reloaded them, so try again.",
};

const OFFLINE_MESSAGE = "You're offline. Reconnect, then try again.";

const UNREACHABLE_MESSAGE = "Frontpage isn't answering right now. Try again in a few minutes.";

const FALLBACK_MESSAGE = "That's a hiccup on our side. Try again in a moment.";

// Every category and feed with its pin place, as the sidebar and pin actions read them from the two lists.
export function pinEntriesOf(categories: readonly Pinnable[], feeds: readonly Pinnable[]): PinEntry[] {
    return [
        ...categories.map(({ id, pinPosition }) => ({ type: 'category' as const, id, pinPosition })),
        ...feeds.map(({ id, pinPosition }) => ({ type: 'feed' as const, id, pinPosition })),
    ];
}

// Where pinning `targets` puts them: after the last pin, in the order given, as the server does. Ones already pinned
// keep their place and aren't listed.
export function pinPlacements(entries: PinEntry[], targets: PinTarget[]): PinEntry[] {
    const pinned = entries.filter((entry) => entry.pinPosition !== null);
    const pinnedKeys = new Set(pinned.map(pinKey));
    const next = Math.max(-1, ...pinned.map((entry) => entry.pinPosition ?? -1)) + 1;

    return targets.filter((target) => !pinnedKeys.has(pinKey(target))).map((target, index) => ({ ...target, pinPosition: next + index }));
}

// What is pinned, in the sidebar's order: lowest position first, then categories before feeds, then by id, as the server
// sorts them (two pins can share a position after an Undo).
export function pinnedOrder(entries: PinEntry[]): (PinEntry & { pinPosition: number })[] {
    const pinned = entries.filter((entry): entry is PinEntry & { pinPosition: number } => entry.pinPosition !== null);

    return pinned.sort((a, b) => a.pinPosition - b.pinPosition || a.type.localeCompare(b.type) || a.id.localeCompare(b.id));
}

// How many pins there would be after pinning `targets`.
export function pinCountAfter(entries: PinEntry[], targets: PinTarget[]): number {
    return entries.filter((entry) => entry.pinPosition !== null).length + pinPlacements(entries, targets).length;
}

// One button for a selection: Pin while any of them isn't pinned (it pins the rest), Unpin once they all are.
export function pinAction(entries: PinEntry[]): 'pin' | 'unpin' {
    return entries.length > 0 && entries.every((entry) => entry.pinPosition !== null) ? 'unpin' : 'pin';
}

// The pins' order (keys) with `key` placed at `index` as the pins are drawn: a row dropped into Pinned. A key already
// among them (a pinned feed's copy dragged up from its category) moves, its own place not counted.
export function orderWithPinAt(keys: string[], key: string, index: number): string[] {
    const own = keys.indexOf(key);
    const others = keys.filter((entry) => entry !== key);
    const at = Math.min(own !== -1 && own < index ? index - 1 : index, others.length);

    return [...others.slice(0, at), key, ...others.slice(at)];
}

export function pinKey(target: PinTarget): string {
    return `${target.type}:${target.id}`;
}

// A request with no answer only blames the connection when the browser says it is offline.
export function pinErrorMessage(failure: RequestFailure): string {
    if (failure.status === 0)
        return failure.offline ? OFFLINE_MESSAGE : UNREACHABLE_MESSAGE;

    return (failure.code && MESSAGES[failure.code]) || FALLBACK_MESSAGE;
}
