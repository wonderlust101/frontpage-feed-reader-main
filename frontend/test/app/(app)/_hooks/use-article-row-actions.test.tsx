// useArticleRowActions: a list row's reader link and its menu's read toggle, which says what happened only once the change is saved.

import { withDom } from '../../../helpers/dom';
import type { ItemSummary } from '@frontpage/shared';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import type { Route } from 'next';
import type { MouseEvent, ReactNode } from 'react';
import { useArticleRowActions } from '../../../../src/app/(app)/_hooks/use-article-row-actions';
import { ReaderNavStoreProvider } from '../../../../src/app/(app)/_lib/reader-nav-store';
import { ReadActionsContext, type ReadActions } from '../../../../src/app/(app)/_lib/shared-library';
import { FeedbackProvider, useFeedbackStore } from '../../../../src/components/feedback/feedback-store';

withDom();

function item(overrides: Partial<ItemSummary> = {}): ItemSummary {
    return {
        id: 'a1',
        shortId: 'a1',
        feed: { id: 'f1', title: 'CSS-Tricks', slug: 'f1', iconUrl: null, categoryId: 'design', health: 'active', language: null },
        title: 'Article 1',
        url: 'https://example.test/1',
        author: null,
        summary: '',
        imageUrl: null,
        publishedAt: null,
        sortAt: '2026-12-04T15:15:00Z',
        firstSeenAt: '2026-12-04T15:15:00Z',
        hasFullContent: false,
        isLinkOnly: false,
        discussionUrl: null,
        isRead: false,
        ...overrides,
    };
}

// `saves`: whether the read change is saved; every request is recorded.
function renderActions(article: ItemSummary, saves: boolean) {
    const marks: boolean[] = [];
    const actions: ReadActions = {
        setRead: async (_items, isRead) => {
            marks.push(isRead);

            return saves;
        },
        markAllRead: async () => true,
    };

    function Session({ children }: { children: ReactNode }) {
        return (
            <FeedbackProvider>
                <ReadActionsContext value={actions}>
                    <ReaderNavStoreProvider>{children}</ReaderNavStoreProvider>
                </ReadActionsContext>
            </FeedbackProvider>
        );
    }

    const { result } = renderHook(() => ({ row: useArticleRowActions(article, { kind: 'category', id: 'design', slug: 'design' }), feedback: useFeedbackStore() }), { wrapper: Session });

    return { result, marks };
}

async function toggle(onToggleRead: () => void) {
    await act(async () => {
        onToggleRead();
        await new Promise((resolve) => setTimeout(resolve, 0));
    });
}

describe('useArticleRowActions', () => {
    test('links the row to its article in the reader, and knows a link that is no safe original', () => {
        const { result } = renderActions(item({ url: 'javascript:alert(1)' }), true);

        expect(result.current.row.target).toEqual({ kind: 'reader', href: '/category/design/a1' as Route });
        expect(result.current.row.hasOriginal).toBe(false);
    });

    test('an item with nothing to read links to its site, named without www.', () => {
        const { result } = renderActions(item({ isLinkOnly: true, url: 'https://www.cockroachlabs.com/blog/v26' }), true);

        expect(result.current.row.target).toEqual({ kind: 'site', href: 'https://www.cockroachlabs.com/blog/v26', site: 'cockroachlabs.com' });
    });

    test('an item with nothing to read and no safe address opens the reader', () => {
        const { result } = renderActions(item({ isLinkOnly: true, url: 'javascript:alert(1)' }), true);

        expect(result.current.row.target.kind).toBe('reader');
    });

    test('opening an item on its site marks it read, as Open original does', async () => {
        const { result, marks } = renderActions(item({ isLinkOnly: true }), true);

        await act(async () => {
            result.current.row.onOpen({ button: 0 } as MouseEvent<HTMLAnchorElement>);
            await new Promise((resolve) => setTimeout(resolve, 0));
        });

        expect(marks).toEqual([true]);
    });

    test('a site address that does not parse ("https://") opens the reader rather than break the list', () => {
        const { result } = renderActions(item({ isLinkOnly: true, url: 'https://' }), true);

        expect(result.current.row.target.kind).toBe('reader');
    });

    test.each([
        ['a middle click', 1, [true]],
        ['a right click', 2, []],
    ])('%s on an item opened on its site', async (_name, button, expected) => {
        const { result, marks } = renderActions(item({ isLinkOnly: true }), true);

        await act(async () => {
            result.current.row.onOpen({ button } as MouseEvent<HTMLAnchorElement>);
            await new Promise((resolve) => setTimeout(resolve, 0));
        });

        expect(marks).toEqual(expected);
    });

    test('opening an item in the reader marks nothing: the reader does', async () => {
        const { result, marks } = renderActions(item(), true);

        await act(async () => {
            result.current.row.onOpen({ button: 0 } as MouseEvent<HTMLAnchorElement>);
            await new Promise((resolve) => setTimeout(resolve, 0));
        });

        expect(marks).toEqual([]);
    });

    test('a read article is marked unread, and that is said', async () => {
        const { result, marks } = renderActions(item({ isRead: true }), true);

        await toggle(result.current.row.onToggleRead);

        expect(marks).toEqual([false]);
        expect(result.current.feedback.getState().said.message).toBe('Marked as unread: Article 1');
    });

    // The save's own failure toast speaks for it; "Marked as read" would be untrue.
    test('nothing is said when the change is not saved', async () => {
        const { result, marks } = renderActions(item(), false);

        await toggle(result.current.row.onToggleRead);

        expect(marks).toEqual([true]);
        expect(result.current.feedback.getState().said.message).toBe('');
    });
});
