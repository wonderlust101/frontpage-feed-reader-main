// One article's "⋯" menu, the same on a list row and in the reader: Mark as read or unread, then a card's Go to feed, Open original
// (a link to a new tab, which reads it) and Copy link. Each caller says what its toggle does (a row announces it, the reader offers Undo).

import type { ItemSummary } from '@frontpage/shared';
import type { Route } from 'next';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { UNDO_WINDOW_MS } from '@/components/feedback/toast';
import { RowActions, type RowAction } from '@/components/ui/row-actions';
import { isWebUrl } from '@/lib/web-url';
import { useReadActions } from '../_lib/shared-library';

// `feedHref`: a card's feed, whose link in the card is the mouse's alone (G15); none on the feed's own page.
export function ArticleMenu({ item, onToggleRead, feedHref }: { item: ItemSummary; onToggleRead: () => void; feedHref?: Route }) {
    const { setRead } = useReadActions();
    const toasts = useFeedbackActions();
    // Old rows may hold a javascript: or data: address from before ingest checked it.
    const href = isWebUrl(item.url) ? item.url : null;

    async function copyLink(link: string) {
        try {
            await navigator.clipboard.writeText(link);
            toasts.show({ tone: 'done', icon: 'copy-link', lead: 'Copied', message: 'The link to the original.', expiresAt: Date.now() + UNDO_WINDOW_MS });
        } catch {
            toasts.show({ tone: 'error', icon: 'copy-link', lead: "Couldn't copy", message: 'The browser kept the clipboard closed. Open the original and copy its address there.' });
        }
    }

    const toggle: RowAction = {
        kind: 'item',
        key: 'read',
        label: item.isRead ? 'Mark as unread' : 'Mark as read',
        // A verb, so no state mark beside it (the dot only ever shows state); an empty icon slot keeps its label in line.
        lead: <span aria-hidden="true" className="w-4 flex-none" />,
        onSelect: onToggleRead,
    };

    const original: RowAction[] = href
        ? [
                { kind: 'link', key: 'open', icon: 'open-original', label: 'Open original', href, external: true, onOpen: () => void setRead([item], true) },
                { kind: 'item', key: 'copy', icon: 'copy-link', label: 'Copy link', onSelect: () => void copyLink(href) },
            ]
        : [];

    const goToFeed: RowAction[] = feedHref ? [{ kind: 'link', key: 'feed', icon: 'feed', label: 'Go to feed', href: feedHref }] : [];
    const links = [...goToFeed, ...original];

    return <RowActions label={`Actions for ${item.title}`} sheetTitle={item.title} groups={links.length > 0 ? [[toggle], links] : [[toggle]]} />;
}
