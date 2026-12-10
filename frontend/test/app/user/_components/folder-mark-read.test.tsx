// A day folder's "Mark N as read": worded with its unread count, hidden in place at 0, says "shown" when Load more cut the
// folder, and marks only its unread rows with an Undo that brings them back.

import { withDom } from '../../../helpers/dom';
import type { ItemSummary } from '@frontpage/shared';
import { act, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, test } from 'bun:test';
import { useEffect } from 'react';
import { FolderMarkRead } from '../../../../src/app/user/_components/folder-mark-read';
import { ReadActionsContext } from '../../../../src/app/user/_lib/shared-library';
import { FeedbackProvider, useFeedbackStore } from '../../../../src/components/feedback/feedback-store';
import { stubReadActions, type ReadActionsStub } from '../../../helpers/read-actions';

withDom();

let read: ReadActionsStub;
let feedback: ReturnType<typeof useFeedbackStore> | undefined;

beforeEach(() => {
    read = stubReadActions();
});

function article(id: string, isRead = false): ItemSummary {
    return {
        id,
        feed: { id: 'f1', title: 'Feed', iconUrl: null, categoryId: null, health: 'active' },
        title: `Article ${id}`,
        url: null,
        author: null,
        summary: '',
        imageUrl: null,
        publishedAt: null,
        sortAt: '2026-12-01T00:00:00.000Z',
        hasFullContent: false,
        isRead,
    };
}

function Probe() {
    const store = useFeedbackStore();

    useEffect(() => {
        feedback = store;
    });

    return null;
}

function show(items: ItemSummary[], isCut = false) {
    return render(
        <FeedbackProvider>
            <ReadActionsContext value={read.actions}>
                <Probe />
                <FolderMarkRead items={items} label="Yesterday" isCut={isCut} />
            </ReadActionsContext>
        </FeedbackProvider>,
    );
}

describe('FolderMarkRead', () => {
    test("is worded with the folder's unread rows, and names the folder for a screen reader", () => {
        show([article('a'), article('b'), article('c', true)]);

        expect(screen.getByRole('button', { name: 'Mark 2 as read: Yesterday' })).toBeTruthy();
    });

    test('a folder cut by Load more says it marks the shown rows', () => {
        show([article('a')], true);

        expect(screen.getByRole('button', { name: 'Mark 1 shown as read: Yesterday' })).toBeTruthy();
    });

    test('with nothing unread it keeps its place but is hidden from everyone', () => {
        const { container } = show([article('a', true)]);
        const button = container.querySelector('button');

        expect(button?.getAttribute('aria-hidden')).toBe('true');
        expect(button?.className).toContain('invisible');
    });

    test('marks only the unread rows, with an Undo that brings exactly those back', async () => {
        show([article('a'), article('b', true), article('c')]);

        await act(async () => screen.getByRole('button', { name: 'Mark 2 as read: Yesterday' }).click());

        expect(read.marks).toEqual([{ ids: ['a', 'c'], isRead: true }]);
        await waitFor(() => expect(feedback?.getState().queue.shown?.message).toBe('Yesterday: 2 articles.'));

        await act(async () => feedback?.getState().queue.shown?.onUndo?.());

        expect(read.marks.at(-1)).toEqual({ ids: ['a', 'c'], isRead: false });
    });
});
