// The reader's feedback: the toast queue's rules through the store, the items an undoable toast covers, the shared
// failure toast, announcements, and Ctrl/Cmd + Z reaching a waiting Undo.

import { withDom } from '../../helpers/dom';
import { fireEvent, render } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { announcementText, createFeedbackStore, FeedbackProvider, useFeedbackStore } from '../../../src/components/app-shell/feedback-store';

withDom();

const DONE = { tone: 'done' as const, lead: 'Deleted', message: 'Design.', group: 'deleted', onUndo: () => {}, expiresAt: Date.now() + 60_000 };

describe('feedback store', () => {
    test('show, close and withdraw follow the queue rules', () => {
        const store = createFeedbackStore();
        const { actions } = store.getState();

        actions.show(DONE);
        actions.show({ tone: 'error', lead: 'Not saved.', message: 'Film is still Sky.' });

        expect(store.getState().queue.shown?.tone).toBe('error');
        expect(actions.has('deleted')).toBeTrue();

        actions.close();
        expect(store.getState().queue.shown?.group).toBe('deleted');

        actions.withdraw('deleted');
        expect(store.getState().queue.shown).toBeNull();
    });

    test("a group's items stay while its toast waits behind an error, and go with it", () => {
        const store = createFeedbackStore();
        const { actions } = store.getState();

        actions.setGroupItems('deleted', ['design']);
        actions.show(DONE);
        actions.show({ tone: 'error', lead: 'Not saved.', message: 'x' });
        expect(actions.groupItems<string>('deleted')).toEqual(['design']);

        actions.withdraw('deleted');
        expect(actions.groupItems<string>('deleted')).toEqual([]);
    });

    test('a failure shows nothing for a 401', () => {
        const store = createFeedbackStore();

        store.getState().actions.fail({ status: 401, retryable: false }, { lead: 'Not saved.', message: 'x', retry: () => {} });

        expect(store.getState().queue.shown).toBeNull();
    });

    test("a failure's Try again closes the toast, then retries", () => {
        const store = createFeedbackStore();
        const order: string[] = [];

        store.getState().actions.fail({ status: 503, retryable: true }, { lead: 'Not saved.', message: 'x', retry: () => order.push(store.getState().queue.shown ? 'retry, toast open' : 'retry') });
        store.getState().queue.shown?.onRetry?.();

        expect(order).toEqual(['retry']);
    });

    test('Try again moves focus after the retry, only when focus was in the toast', () => {
        const store = createFeedbackStore();
        const order: string[] = [];
        const toastBox = document.body.appendChild(Object.assign(document.createElement('div'), { className: 'toast' }));
        const toastButton = toastBox.appendChild(document.createElement('button'));
        const elsewhere = document.body.appendChild(document.createElement('button'));
        const failure = { status: 503, retryable: true };
        const toast = { lead: 'Not saved.', message: 'x', retry: () => order.push('retry'), afterRetry: () => order.push('afterRetry') };

        toastButton.focus();
        store.getState().actions.fail(failure, toast);
        store.getState().queue.shown?.onRetry?.();
        expect(order).toEqual(['retry', 'afterRetry']);

        order.length = 0;
        elsewhere.focus();
        store.getState().actions.fail(failure, toast);
        store.getState().queue.shown?.onRetry?.();
        expect(order).toEqual(['retry']);
        document.body.replaceChildren();
    });

    test('a failure that retrying cannot fix offers no Try again', () => {
        const store = createFeedbackStore();

        store.getState().actions.fail({ status: 409, retryable: false }, { lead: 'Not saved.', message: 'x', retry: () => {} });

        expect(store.getState().queue.shown?.onRetry).toBeUndefined();
    });

    test('the same words twice still change what is announced', () => {
        const store = createFeedbackStore();

        store.getState().actions.announce('Moved back.');

        const first = announcementText(store.getState());

        store.getState().actions.announce('Moved back.');

        expect(announcementText(store.getState())).not.toBe(first);
    });

    test('Ctrl+Z runs the Undo waiting behind an error, but not from a text field', () => {
        let undone = 0;
        let store: ReturnType<typeof useFeedbackStore> | undefined;

        function Probe() {
            store = useFeedbackStore();

            return null;
        }

        render(
            <FeedbackProvider>
                <Probe />
            </FeedbackProvider>,
        );

        store?.getState().actions.show({ ...DONE, onUndo: () => undone++ });
        store?.getState().actions.show({ tone: 'error', lead: 'Not saved.', message: 'x' });

        // A field the reader is typing in; React needn't draw it to count.
        const field = document.body.appendChild(document.createElement('input'));

        field.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }));
        field.remove();
        expect(undone).toBe(0);

        fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true });
        expect(undone).toBe(1);
    });
});
