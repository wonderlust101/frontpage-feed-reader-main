'use client';

// Pinning and unpinning, shown at once and taken back if the server refuses. Pins live on the categories and
// subscriptions themselves, so `place` writes each new position into whichever list holds that row.

import { MAX_PINS, type PinTarget, type PinsRequest } from '@frontpage/shared';
import type { ToastQueueApi } from '@/components/app-shell/use-toast-queue';
import type { RequestFailure } from '@/lib/api-request';
import { CATEGORIES_KEY, SUBSCRIPTIONS_KEY } from '@/lib/query-keys';
import { useListWrite } from '@/lib/use-list-write';
import { pinCountAfter, pinErrorMessage, pinKey, pinnedOrder, pinPlacements, type PinEntry } from './pins';

type PinsOptions = {
    // Read when an action runs, not when its menu was drawn: a menu kept from an earlier render, or a second pin in the
    // same moment, still pins after the last pin as it is now.
    readEntries: () => PinEntry[];
    place: (placements: PinEntry[]) => void;
    toasts: ToastQueueApi;
    // Reads the lists again: the pins changed in another tab.
    reload: () => void;
};

const LIMIT_REACHED: RequestFailure = { status: 409, code: 'pin_limit_reached', retryable: false };

export function usePins({ readEntries, place, toasts, reload }: PinsOptions) {
    // Pins live on both lists, so a pin write holds back reads of both.
    const send = useListWrite([CATEGORIES_KEY, SUBSCRIPTIONS_KEY]);

    // A 401 has already sent the reader to sign in, so it shows nothing.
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
        const entries = readEntries();
        const placements = pinPlacements(entries, targets);

        if (placements.length === 0)
            return true;

        // Caught here first, so the pins never show and then vanish.
        if (pinCountAfter(entries, targets) > MAX_PINS) {
            showFailure('Not pinned.', LIMIT_REACHED, () => {});

            return false;
        }

        place(placements);

        const { failure } = await send('POST', '/api/pins', { pins: targets } satisfies PinsRequest);

        if (!failure)
            return true;

        place(placements.map((placement) => ({ ...placement, pinPosition: null })));
        showFailure('Not pinned.', failure, () => void pin(targets));

        return false;
    }

    async function unpin(targets: PinTarget[]) {
        const keys = new Set(targets.map(pinKey));
        const previous = readEntries().filter((entry) => entry.pinPosition !== null && keys.has(pinKey(entry)));

        if (previous.length === 0)
            return;

        place(previous.map((entry) => ({ ...entry, pinPosition: null })));

        const { failure } = await send('POST', '/api/pins/delete', { pins: previous.map(({ type, id }) => ({ type, id })) } satisfies PinsRequest);

        if (!failure)
            return;

        place(previous);
        showFailure('Still pinned.', failure, () => void unpin(targets));
    }

    // `order` is every pin in its new order; the positions follow it from 0, as the server numbers them.
    async function reorder(order: PinTarget[]) {
        const previous = pinnedOrder(readEntries());

        place(order.map((target, index) => ({ ...target, pinPosition: index })));

        const { failure } = await send('PUT', '/api/pins/order', { pins: order } satisfies PinsRequest);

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
