// ArticleMenu: an article's "⋯" menu. A row whose feed sent a discussion elsewhere (Hacker News) names its two ways out,
// the article and the discussion, each with its site; others keep Open original.

import '../../../helpers/popover';
import { withDom } from '../../../helpers/dom';
import type { ItemSummary } from '@frontpage/shared';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { Activity } from 'react';
import { ArticleMenu } from '../../../../src/app/(app)/_components/article-menu';
import { ReadActionsContext, type ReadActions } from '../../../../src/app/(app)/_lib/shared-library';
import { FeedbackProvider } from '../../../../src/components/feedback/feedback-store';

withDom();

function item(overrides: Partial<ItemSummary> = {}): ItemSummary {
    return {
        id: 'a1',
        shortId: 'a1',
        feed: { id: 'f1', title: 'Hacker News', slug: 'f1', iconUrl: null, categoryId: null, health: 'active', language: null },
        title: 'New versions of CockroachDB',
        url: 'https://www.cockroachlabs.com/blog/v26',
        author: null,
        summary: '',
        imageUrl: null,
        publishedAt: null,
        sortAt: '2026-12-04T15:15:00Z',
        firstSeenAt: '2026-12-04T15:15:00Z',
        hasFullContent: false,
        isLinkOnly: true,
        discussionUrl: 'https://news.ycombinator.com/item?id=1',
        isRead: false,
        ...overrides,
    };
}

// Opens the menu; returns the read marks it asked for.
async function openMenu(article: ItemSummary) {
    const marks: boolean[] = [];
    const actions: ReadActions = {
        setRead: async (_items, isRead) => {
            marks.push(isRead);

            return true;
        },
        markAllRead: async () => true,
    };

    render(
        <FeedbackProvider>
            <ReadActionsContext value={actions}>
                <ArticleMenu item={article} onToggleRead={() => {}} />
            </ReadActionsContext>
        </FeedbackProvider>,
    );
    act(() => screen.getByRole('button', { name: `Actions for ${article.title}` }).click());
    await waitFor(() => expect(screen.queryAllByRole('menuitem').length > 0).toBe(true));

    return marks;
}

const names = () => screen.getAllByRole('menuitem').map((menuItem) => menuItem.textContent);

describe('ArticleMenu', () => {
    test('with a discussion: Open article and Open discussion, each over its site, in new tabs', async () => {
        await openMenu(item());

        const article = screen.getByRole('menuitem', { name: /^Open Article/ });
        const discussion = screen.getByRole('menuitem', { name: /^Open Discussion/ });

        expect(names()).toEqual([
            'Mark as Read',
            'Open Articlecockroachlabs.com (opens in a new tab)',
            'Open Discussionnews.ycombinator.com (opens in a new tab)',
            'Copy Link',
        ]);
        expect([article.getAttribute('href'), article.getAttribute('target'), article.getAttribute('rel')]).toEqual([
            'https://www.cockroachlabs.com/blog/v26',
            '_blank',
            'noopener noreferrer',
        ]);
        expect([discussion.getAttribute('href'), discussion.getAttribute('target'), discussion.getAttribute('rel')]).toEqual([
            'https://news.ycombinator.com/item?id=1',
            '_blank',
            'noopener noreferrer',
        ]);
        expect(discussion.querySelector('svg.lucide-message-square') !== null).toBe(true);
    });

    test('opening the article marks it read; opening the discussion does not', async () => {
        const marks = await openMenu(item());

        fireEvent.click(screen.getByRole('menuitem', { name: /^Open Discussion/ }));
        expect(marks).toEqual([]);

        await act(async () => screen.getByRole('button', { name: 'Actions for New versions of CockroachDB' }).click());
        await waitFor(() => expect(screen.queryAllByRole('menuitem').length > 0).toBe(true));
        fireEvent.click(screen.getByRole('menuitem', { name: /^Open Article/ }));
        expect(marks).toEqual([true]);
    });

    test('a middle click on Open article marks it read too; a right click does not', async () => {
        const marks = await openMenu(item());
        const article = screen.getByRole('menuitem', { name: /^Open Article/ });

        fireEvent(article, new MouseEvent('auxclick', { bubbles: true, button: 2 }));
        fireEvent(article, new MouseEvent('auxclick', { bubbles: true, button: 1 }));

        expect(marks).toEqual([true]);
    });

    test('without a discussion, the menu keeps Open original, with no site line', async () => {
        await openMenu(item({ discussionUrl: null, isLinkOnly: false }));

        expect(names()).toEqual(['Mark as Read', 'Open Original (opens in a new tab)', 'Copy Link']);
    });

    test('an unsafe discussion address is left out', async () => {
        await openMenu(item({ discussionUrl: 'javascript:alert(1)' }));

        expect(names()).toEqual(['Mark as Read', 'Open Original (opens in a new tab)', 'Copy Link']);
    });

    test('the Copied pill goes with the reader: a list they come back to doesn’t show it again', async () => {
        const wait = async () => act(async () => Bun.sleep(5));

        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => {} } });

        const actions: ReadActions = { setRead: async () => true, markAllRead: async () => true };
        const page = (mode: 'visible' | 'hidden') => (
            <FeedbackProvider>
                <ReadActionsContext value={actions}>
                    <Activity mode={mode}><ArticleMenu item={item()} /></Activity>
                </ReadActionsContext>
            </FeedbackProvider>
        );
        const { rerender } = render(page('visible'));

        act(() => screen.getByRole('button', { name: /^Actions for/ }).click());
        await wait();
        act(() => screen.getByRole('menuitem', { name: 'Copy Link' }).click());
        await waitFor(() => expect(screen.queryByText('Copied')).not.toBeNull());

        rerender(page('hidden'));
        rerender(page('visible'));
        await wait();
        expect(screen.queryByText('Copied')).toBeNull();
        Reflect.deleteProperty(navigator, 'clipboard');
    });
});
