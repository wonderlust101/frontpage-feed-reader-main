// One article's "⋯" menu, the same on a list row and in the reader: Mark as read or unread, then Open original (which
// reads it) and Copy link. Each caller says what its toggle does (a row announces it, the reader offers Undo).

import type { ItemSummary } from '@frontpage/shared';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { UNDO_WINDOW_MS } from '@/components/feedback/toast';
import { RowActions, type RowAction } from '@/components/ui/row-actions';
import { isWebUrl } from '@/lib/web-url';
import { useReadActions } from '../_lib/shared-library';

export function ArticleMenu({ item, onToggleRead }: { item: ItemSummary; onToggleRead: () => void }) {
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
                {
                    kind: 'item',
                    key: 'open',
                    icon: 'open-original',
                    label: 'Open original',
                    onSelect: () => {
                        window.open(href, '_blank', 'noopener,noreferrer');
                        void setRead([item], true);
                    },
                },
                { kind: 'item', key: 'copy', icon: 'copy-link', label: 'Copy link', onSelect: () => void copyLink(href) },
            ]
        : [];

    return <RowActions label={`Actions for ${item.title}`} sheetTitle={item.title} groups={original.length > 0 ? [[toggle], original] : [[toggle]]} />;
}
