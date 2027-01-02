'use client';

// Pinning and unpinning, shown at once and taken back if the server refuses. Pins live on the categories and
// subscriptions themselves, so `place` writes each new position into whichever list holds that row.

import { MAX_PINS, type PinTarget, type PinsRequest } from '@frontpage/shared';
import { useRef } from 'react';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import type { RequestFailure } from '@/lib/api/browser';
import { inTurn } from '@/lib/in-turn';
import { BOTH_LISTS } from '@/lib/query/keys';
import { useListWrite } from '@/lib/hooks/use-list-write';
import { pinErrorMessage } from '../pin-errors';
import { pinCountAfter, pinKey, pinnedOrder, pinPlacements, type PinEntry } from '../pins';

interface PinsOptions {
    // Read when an action runs, not when its menu was drawn: a menu kept from an earlier render, or a second pin in the
    // same moment, still pins after the last pin as it is now.
    readEntries: () => PinEntry[];
    place: (placements: PinEntry[]) => void;
    // Reads the lists again: the pins changed in another tab, or something pinned is gone.
    reload: () => void;
}

const LIMIT_REACHED: RequestFailure = { status: 409, code: 'pin_limit_reached', retryable: false };

export function usePins({ readEntries, place, reload }: PinsOptions) {
    const toasts = useFeedbackActions();
    // Pins live on both lists, so a pin write holds back reads of both.
    const write = useListWrite(BOTH_LISTS);
    // The moves still on their way, and the order the server has meanwhile: what a refused move goes back to.
    const moves = useRef<{ count: number; saved: PinTarget[] }>({ count: 0, saved: [] });

    // One at a time, in the order they were made: each is worked out from the pins as the ones before it leave them.
    function send(method: 'POST' | 'PUT', path: string, pins: PinTarget[]) {
        return inTurn('pins', () => write(method, path, { pins } satisfies PinsRequest));
    }

    function showFailure(lead: string, failure: RequestFailure, retry: () => void) {
        if (failure.status === 404)
            reload();

        toasts.fail(failure, { lead, reason: pinErrorMessage(failure), retry });
    }

    // Resolves to whether they are pinned now. `order`: every pin as it should stand with these in it. It shows at once, but
    // the server puts a new pin last and reorders only pins it has, so it is sent once they are saved.
    const pin = async (targets: PinTarget[], order?: PinTarget[]): Promise<boolean> => {
        const entries = readEntries();
        const placements = pinPlacements(entries, targets);

        if (placements.length === 0)
            return true;

        // Caught here first, so the pins never show and then vanish.
        if (pinCountAfter(entries, targets) > MAX_PINS) {
            showFailure('Not pinned', LIMIT_REACHED, () => {});

            return false;
        }

        place(placements);

        const saved = pinnedOrder(readEntries());

        if (order)
            show(order);

        const { failure } = await send('POST', '/api/pins', targets);

        if (!failure) {
            if (order?.some((target, index) => !saved[index] || pinKey(target) !== pinKey(saved[index])))
                void reorder(order, saved);

            return true;
        }

        place(placements.map((placement) => ({ ...placement, pinPosition: null })));
        showFailure('Not pinned', failure, () => void pin(targets, order));

        return false;
    };

    const unpin = async (targets: PinTarget[]) => {
        const keys = new Set(targets.map(pinKey));
        const previous = readEntries().filter((entry) => entry.pinPosition !== null && keys.has(pinKey(entry)));

        if (previous.length === 0)
            return;

        place(previous.map((entry) => ({ ...entry, pinPosition: null })));

        const { failure } = await send('POST', '/api/pins/delete', previous.map(({ type, id }) => ({ type, id })));

        if (!failure)
            return;

        place(previous);
        showFailure('Still pinned', failure, () => void unpin(targets));
    };

    // `order` is every pin in its new order; the positions follow it from 0, as the server numbers them. `saved` is the order
    // the server has now, where that isn't the one showing.
    const reorder = async (order: PinTarget[], saved: PinTarget[] = pinnedOrder(readEntries())) => {
        if (moves.current.count === 0)
            moves.current.saved = saved;

        moves.current.count += 1;
        show(order);

        const { failure } = await send('PUT', '/api/pins/order', order);

        moves.current.count -= 1;

        if (!failure) {
            moves.current.saved = order;

            return;
        }

        // A newer move has every pin in it, so it settles where they stand.
        if (moves.current.count > 0)
            return;

        // Pinned or unpinned in another tab: this order was out of date, so the lists are read again.
        if (failure.code === 'pins_changed') {
            reload();
            showFailure('Not moved', failure, () => {});

            return;
        }

        // Not the ones unpinned meanwhile.
        const pinned = new Set(pinnedOrder(readEntries()).map(pinKey));

        show(moves.current.saved.filter((target) => pinned.has(pinKey(target))));
        showFailure('Not moved', failure, () => void reorder(order));
    };

    function show(order: PinTarget[]) {
        place(order.map((target, index) => ({ ...target, pinPosition: index })));
    }

    return { pin, unpin, reorder };
}
