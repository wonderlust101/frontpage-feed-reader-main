'use client';

// Pinning and unpinning, shown at once and taken back if the server refuses. Pins live on the categories and
// subscriptions themselves, so `place` writes each new position into whichever list holds that row.

import { MAX_PINS, type PinTarget, type PinsRequest } from '@frontpage/shared';
import { useEffect, useRef } from 'react';
import type { ToastQueueApi } from '@/components/app-shell/use-toast-queue';
import { apiRequest, type RequestFailure } from '@/lib/api-request';
import { pinCountAfter, pinErrorMessage, pinKey, pinnedOrder, pinPlacements, type PinEntry } from './pins';

type PinsOptions = {
    entries: PinEntry[];
    place: (placements: PinEntry[]) => void;
    toasts: ToastQueueApi;
    // Reads the lists again: the pins changed in another tab.
    reload: () => void;
};

const LIMIT_REACHED: RequestFailure = { status: 409, code: 'pin_limit_reached', retryable: false };

export function usePins({ entries: currentEntries, place, toasts, reload }: PinsOptions) {
    // Read when an action runs, not when its menu was drawn: a menu kept from an earlier render still pins after the last
    // pin as it is now.
    const entriesRef = useRef(currentEntries);

    useEffect(() => {
        entriesRef.current = currentEntries;
    });

    // A 401 means the session ended: the other stores send the reader to sign in on their next request.
    function showFailure(lead: string, failure: RequestFailure, retry: () => void) {
        if (failure.status === 401)
            return;

        toasts.show({
            tone: 'error',
            lead,
            message: pinErrorMessage(failure),
            onRetry: failure.retryable
                ? () => {
                        toasts.close();
                        retry();
                    }
                : undefined,
        });
    }

    // Resolves to whether they are pinned now (a drag that pins at a place reorders only after that).
    async function pin(targets: PinTarget[]): Promise<boolean> {
        const entries = entriesRef.current;
        const placements = pinPlacements(entries, targets);

        if (placements.length === 0)
            return true;

        // Caught here first, so the pins never show and then vanish.
        if (pinCountAfter(entries, targets) > MAX_PINS) {
            showFailure('Not pinned.', LIMIT_REACHED, () => {});

            return false;
        }

        place(placements);

        const { failure } = await apiRequest('POST', '/api/pins', { pins: targets } satisfies PinsRequest);

        if (!failure)
            return true;

        place(placements.map((placement) => ({ ...placement, pinPosition: null })));
        showFailure('Not pinned.', failure, () => void pin(targets));

        return false;
    }

    async function unpin(targets: PinTarget[]) {
        const keys = new Set(targets.map(pinKey));
        const previous = entriesRef.current.filter((entry) => entry.pinPosition !== null && keys.has(pinKey(entry)));

        if (previous.length === 0)
            return;

        place(previous.map((entry) => ({ ...entry, pinPosition: null })));

        const { failure } = await apiRequest('POST', '/api/pins/delete', { pins: previous.map(({ type, id }) => ({ type, id })) } satisfies PinsRequest);

        if (!failure)
            return;

        place(previous);
        showFailure('Still pinned.', failure, () => void unpin(targets));
    }

    // `order` is every pin in its new order; the positions follow it from 0, as the server numbers them.
    async function reorder(order: PinTarget[]) {
        const previous = pinnedOrder(entriesRef.current);

        place(order.map((target, index) => ({ ...target, pinPosition: index })));

        const { failure } = await apiRequest('PUT', '/api/pins/order', { pins: order } satisfies PinsRequest);

        if (!failure)
            return;

        // Pinned or unpinned in another tab: this order was out of date, so the lists are read again.
        if (failure.code === 'pins_changed') {
            reload();
            showFailure('Not moved.', failure, () => {});

            return;
        }

        place(previous);
        showFailure('Not moved.', failure, () => void reorder(order));
    }

    return { pin, unpin, reorder };
}
