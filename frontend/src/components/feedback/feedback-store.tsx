'use client';

// What the reader is told: the one toast (rules in toast-queue.ts), the items an undoable toast covers, and what a
// screen reader hears of a change with no toast. One store per reader, so a delete in Settings joins the sidebar's toast.

import { useEffect, type ReactNode } from 'react';
import { createStore } from 'zustand/vanilla';
import type { RequestFailure } from '@/lib/api/browser';
import { createStoreContext } from '@/lib/store-context';
import { isTypingTarget } from '@/lib/typing-target';
import { closeToast, hasToast, MESSAGE_WINDOW_MS, NO_TOASTS, pushToast, waitingUndo, withdrawToast, type NewToast, type ToastQueue } from './toast-queue';

export interface FeedbackActions {
    show: (toast: NewToast) => void;
    has: (group: string) => boolean;
    withdraw: (group: string) => void;
    close: () => void;
    // Closed from inside the toast: focus goes where the toast says.
    dismiss: () => void;
    // An inline error is now the news, so an earlier error toast would only compete with it.
    clearError: () => void;
    // A failed save: nothing for a 401 (the reader is already being sent to sign in); Try again only when retrying can
    // fix it. `reason` shows when Try again isn't the whole answer. `afterRetry` moves focus once Try again has closed the toast from under it.
    fail: (failure: RequestFailure, toast: FailureToast) => void;
    // The items `group`'s toast covers (deleted categories, say), while that toast shows or waits; none once it's gone.
    groupItems: <T>(group: string) => T[];
    setGroupItems: (group: string, items: unknown[]) => void;
    announce: (message: string) => void;
}

interface FailureToast extends Pick<NewToast, 'label' | 'lead' | 'name' | 'message' | 'refocus'> {
    reason: string;
    retry?: () => void;
    afterRetry?: () => void;
}

export interface FeedbackState {
    queue: ToastQueue;
    lastId: number;
    items: Record<string, unknown[]>;
    // `count` makes the same words twice running still change the region's text (see announcementText).
    said: { message: string; count: number };
    actions: FeedbackActions;
}

export const { Provider: FeedbackStoreProvider, useSelect: useFeedback, useStoreApi: useFeedbackStore } = createStoreContext(createFeedbackStore, 'useFeedback');

export function createFeedbackStore() {
    return createStore<FeedbackState>()((set, get) => {
        function setQueue(queue: ToastQueue) {
            set({ queue });
        }

        function nextId(): number {
            const id = get().lastId + 1;

            set({ lastId: id });

            return id;
        }

        function close() {
            setQueue(closeToast(get().queue, Date.now(), nextId()));
        }

        return {
            queue: NO_TOASTS,
            lastId: 0,
            items: {},
            said: { message: '', count: 0 },
            actions: {
                show: (toast) => {
                    const windowMs = toast.windowMs ?? MESSAGE_WINDOW_MS;

                    setQueue(pushToast(get().queue, { ...toast, id: nextId(), windowMs, expiresAt: Date.now() + windowMs }));
                },
                has: (group) => hasToast(get().queue, group),
                withdraw: (group) => setQueue(withdrawToast(get().queue, group)),
                close,
                // Strictly inside the toast: when its time runs out focus is never there, so an expiring toast moves nothing.
                dismiss: () => {
                    if (document.activeElement?.closest('.toast'))
                        get().queue.shown?.refocus?.();

                    close();
                },
                clearError: () => {
                    if (get().queue.shown?.tone === 'error')
                        close();
                },
                fail: (failure, { reason, message, retry, afterRetry, ...toast }) => {
                    if (failure.status === 401)
                        return;

                    function retryNow() {
                        const wasInToast = isFocusInToast();

                        close();
                        retry?.();

                        if (wasInToast)
                            afterRetry?.();
                    }

                    const onRetry = failure.retryable && retry ? retryNow : undefined;
                    // A hiccup on our side: Try again says enough, once the toast says what it is about.
                    const isPlain = onRetry && failure.status !== 0 && (toast.name || message);

                    get().actions.show({ ...toast, tone: 'error', message: isPlain ? message : [message, reason].filter(Boolean).join(' '), onRetry });
                },
                // The store holds any group's items; each caller reads back the kind it wrote under its own group.
                groupItems<T>(group: string): T[] {
                    return hasToast(get().queue, group) ? ((get().items[group] ?? []) as T[]) : [];
                },
                setGroupItems: (group, items) => set((state) => ({ items: { ...state.items, [group]: items } })),
                announce: (message) => set((state) => ({ said: { message, count: state.said.count + 1 } })),
            },
        };
    });
}

// Every other message ends in a no-break space, so the same words twice running (a second "Moved back") still change
// the region's text and are read again; screen readers don't speak the space.
export function announcementText(state: FeedbackState): string {
    return state.said.message + (state.said.count % 2 === 1 ? ' ' : '');
}

// The store's actions never change, so this never redraws its caller.
export function useFeedbackActions(): FeedbackActions {
    return useFeedback((state) => state.actions);
}

// The reader's feedback, with Ctrl/Cmd + Z reaching the waiting toast's Undo as the Undo on screen would.
export function FeedbackProvider({ children }: { children: ReactNode }) {
    return (
        <FeedbackStoreProvider>
            <UndoShortcut />
            {children}
        </FeedbackStoreProvider>
    );
}

// Undo and Try again remove the toast under the reader's focus. It is only moved when it was there (or nowhere, as after
// a click in Safari), never when Ctrl/Cmd + Z was pressed from somewhere else on the page.
export function isFocusInToast(): boolean {
    const active = document.activeElement;

    return !active || active === document.body || active.closest('.toast') !== null;
}

function UndoShortcut() {
    const store = useFeedbackStore();

    useEffect(() => {
        function undoWaiting(event: KeyboardEvent) {
            const isUndoKey = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z';
            const onUndo = isUndoKey && !isTypingTarget(event.target) ? waitingUndo(store.getState().queue, Date.now()) : null;

            if (!onUndo)
                return;

            event.preventDefault();
            onUndo();
        }

        window.addEventListener('keydown', undoWaiting);

        return () => window.removeEventListener('keydown', undoWaiting);
    }, [store]);

    return null;
}
