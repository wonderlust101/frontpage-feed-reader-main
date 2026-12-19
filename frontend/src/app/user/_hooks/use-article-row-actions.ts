'use client';

// What an article does in any layout (a List or Media row, a card): where its title goes (the reader, or the site of an
// item with nothing to read), whether it has a safe original, the click that tells the reader's Back where to return or
// marks a site's article read, and its menu's read toggle.

import type { ItemSummary } from '@frontpage/shared';
import type { MouseEvent } from 'react';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import type { ItemScope } from '@/features/items/items-query';
import { readerArticleHref, readerListHref } from '@/lib/routes';
import type { ArticleTarget } from '@/features/items/components/article-row';
import { isWebUrl, siteHost } from '@/lib/web-url';
import { isPlainClick } from '../_lib/plain-click';
import { useReaderNavStore } from '../_lib/reader-nav-store';
import { useReadActions } from '../_lib/shared-library';

export function useArticleRowActions(item: ItemSummary, scope: ItemScope) {
    const readerNav = useReaderNavStore();
    const { setRead } = useReadActions();
    const toasts = useFeedbackActions();

    const siteUrl = item.isLinkOnly && isWebUrl(item.url) ? item.url : null;
    const site = siteUrl && siteHost(siteUrl);
    const target: ArticleTarget = siteUrl && site ? { kind: 'site', href: siteUrl, site } : { kind: 'reader', href: readerArticleHref(scope, item.id) };

    // The reader's Back goes back in history to this list (D7); a click that opens another tab leaves this one here. A
    // site's article is read once opened, as the menu's Open original marks it.
    function onOpen(event: MouseEvent<HTMLAnchorElement>) {
        // A middle click (auxclick, button 1) opens the tab too; a right click (button 2) only opens the context menu.
        if (target.kind === 'site') {
            if (event.button <= 1)
                void setRead([item], true);
        } else if (isPlainClick(event))
            readerNav.getState().setOpenedFrom({ href: readerListHref(scope), itemId: item.id });
    }

    // Focus goes back to "⋯", whose name doesn't change, so a screen reader hears the result instead.
    async function toggleRead() {
        const isRead = !item.isRead;

        if (await setRead([item], isRead))
            toasts.announce(`Marked as ${isRead ? 'read' : 'unread'}: ${item.title}`);
    }

    return {
        target,
        hasOriginal: isWebUrl(item.url),
        onOpen,
        onToggleRead: () => void toggleRead(),
    };
}
