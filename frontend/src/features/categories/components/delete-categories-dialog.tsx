'use client';

// Asks before deleting one category or several: what goes, where their feeds go (Uncategorized), what stays, and when
// Undo can't be offered afterwards. The sidebar and Settings ask in the same words.

import { MAX_UNDO_ENTRIES } from '@frontpage/shared';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { joinNames } from '@/lib/join-names';

interface DeleteCategoriesDialogProps {
    // Empty while closed.
    names: string[];
    feedCount: number;
    onConfirm: () => void;
    onCancel: () => void;
}

export function DeleteCategoriesDialog({ names, feedCount, onConfirm, onCancel }: DeleteCategoriesDialogProps) {
    const isOne = names.length === 1;
    const title = isOne ? `Delete ${names[0]}?` : `Delete ${names.length} Categories?`;
    const owner = isOne ? 'Its' : 'Their';
    const feeds = feedCount === 1 ? `${owner} 1 feed moves` : `${owner} ${feedCount.toLocaleString('en')} feeds move`;
    const whatMoves = feedCount === 0 ? `${isOne ? 'It has' : 'They have'} no feeds.` : `${feeds} to Uncategorized, and ${feedCount === 1 ? 'its' : 'their'} articles stay.`;

    return (
        <ConfirmDialog open={names.length > 0} title={title} confirmLabel={isOne ? 'Delete Category' : `Delete ${names.length} Categories`} onConfirm={onConfirm} onCancel={onCancel}>
            <p>
                {!isOne && `${joinNames(names)} go. `}
                {whatMoves}
            </p>
            {feedCount > MAX_UNDO_ENTRIES && <p className="mt-2 font-semibold">That&rsquo;s more than {MAX_UNDO_ENTRIES} feeds, so this can&rsquo;t be undone.</p>}
        </ConfirmDialog>
    );
}
