'use client';

// "Mark all as read" for one category or feed, with Undo: the server answers with what it changed, and that answer
// sent back unchanged undoes it.

import type { MarkAllReadRequest, MarkAllReadResponse, ReadUndo, UndoMarkAllReadResponse } from '@frontpage/shared';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { UNDO_WINDOW_MS } from '@/components/feedback/toast';
import type { ToastMessage } from '@/components/feedback/toast-queue';
import type { RequestFailure } from '@/lib/api/browser';
import { failureMessage } from '@/lib/failure-message';
import { CATEGORIES_ONLY } from '@/lib/query/keys';
import { useListWrite } from '@/lib/hooks/use-list-write';

// A category id (or UNCATEGORIZED), or a feed id (not a subscription id), as POST /api/items/mark-all-read takes them.
export type MarkAllReadScope = { category: string } | { feed: string };

interface MarkAllReadOptions {
    // Unread counts changed, so the lists showing them should read them again.
    onCountsChanged: () => void;
}

const MARKED_GROUP = 'marked-read';

export function useMarkAllRead({ onCountsChanged }: MarkAllReadOptions) {
    const toasts = useFeedbackActions();
    // It changes the unread counts, so a categories read already on its way would bring back the old ones.
    const send = useListWrite(CATEGORIES_ONLY);

    function showFailure(lead: string, name: string, failure: RequestFailure, retry: () => void) {
        toasts.fail(failure, { lead, message: `${name}. ${failureMessage(failure, {})}`, retry });
    }

    const unmark = async (undo: ReadUndo, name: string) => {
        toasts.withdraw(MARKED_GROUP);

        const { failure } = await send<UndoMarkAllReadResponse>('POST', '/api/items/mark-all-read/undo', undo);

        onCountsChanged();

        if (failure)
            showFailure("Couldn't bring back unread", name, failure, () => void unmark(undo, name));
    };

    function markedToast(undo: ReadUndo | null, name: string): Omit<ToastMessage, 'id'> {
        return {
            tone: 'done',
            icon: 'mark-all-read',
            lead: 'Marked as read',
            message: undo ? `Everything in ${name}.` : `Everything in ${name}. This one was too big to undo.`,
            onUndo: undo ? () => void unmark(undo, name) : undefined,
            group: MARKED_GROUP,
            expiresAt: Date.now() + UNDO_WINDOW_MS,
        };
    }

    const markAllRead = async (scope: MarkAllReadScope, name: string) => {
        const { data, failure } = await send<MarkAllReadResponse>('POST', '/api/items/mark-all-read', scope satisfies MarkAllReadRequest);

        if (failure) {
            showFailure("Couldn't mark as read", name, failure, () => void markAllRead(scope, name));

            return;
        }

        onCountsChanged();

        toasts.show(markedToast(data.undo, name));
    };

    return { markAllRead };
}
