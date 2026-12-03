'use client';

// "Mark all as read" for one category or feed, with Undo: the server answers with what it changed, and that answer
// sent back unchanged undoes it.

import type { MarkAllReadRequest, MarkAllReadResponse, ReadUndo, UndoMarkAllReadResponse } from '@frontpage/shared';
import type { ToastQueueApi } from '@/components/app-shell/use-toast-queue';
import { UNDO_WINDOW_MS } from '@/components/ui/toast';
import type { RequestFailure } from '@/lib/api-request';
import { CATEGORIES_KEY } from '@/lib/query-keys';
import { useListWrite } from '@/lib/use-list-write';

// A category id (or UNCATEGORIZED), or a feed id (not a subscription id), as POST /api/items/mark-all-read takes them.
export type MarkAllReadScope = { category: string } | { feed: string };

type MarkAllReadOptions = {
    toasts: ToastQueueApi;
    // Unread counts changed, so the lists showing them should read them again.
    onCountsChanged: () => void;
};

const MARKED_GROUP = 'marked-read';

export function useMarkAllRead({ toasts, onCountsChanged }: MarkAllReadOptions) {
    // It changes the unread counts, so a categories read already on its way would bring back the old ones.
    const send = useListWrite([CATEGORIES_KEY]);

    function showFailure(lead: string, name: string, failure: RequestFailure, retry: () => void) {
        // A 401 has already sent the reader to sign in, so it shows nothing.
        if (failure.status === 401)
            return;

        toasts.show({
            tone: 'error',
            lead,
            message: `${name}. ${connectionMessage(failure)}`,
            onRetry: failure.retryable
                ? () => {
                        toasts.close();
                        retry();
                    }
                : undefined,
        });
    }

    async function markAllRead(scope: MarkAllReadScope, name: string) {
        const { data, failure } = await send<MarkAllReadResponse>('POST', '/api/items/mark-all-read', scope satisfies MarkAllReadRequest);

        if (failure) {
            showFailure("Couldn't mark as read", name, failure, () => void markAllRead(scope, name));

            return;
        }

        onCountsChanged();

        const { undo } = data;

        toasts.show({
            tone: 'done',
            icon: 'mark-all-read',
            lead: 'Marked as read',
            message: undo ? `Everything in ${name}.` : `Everything in ${name}. This one was too big to undo.`,
            onUndo: undo ? () => void unmark(undo, name) : undefined,
            group: MARKED_GROUP,
            expiresAt: Date.now() + UNDO_WINDOW_MS,
        });
    }

    async function unmark(undo: ReadUndo, name: string) {
        toasts.withdraw(MARKED_GROUP);

        const { failure } = await send<UndoMarkAllReadResponse>('POST', '/api/items/mark-all-read/undo', undo);

        onCountsChanged();

        if (failure)
            showFailure("Couldn't bring back unread", name, failure, () => void unmark(undo, name));
    }

    return { markAllRead };
}

function connectionMessage(failure: RequestFailure): string {
    if (failure.status === 0)
        return failure.offline ? "You're offline. Reconnect, then try again." : "Frontpage isn't answering right now. Try again in a few minutes.";

    return "That's a hiccup on our side. Try again in a moment.";
}
