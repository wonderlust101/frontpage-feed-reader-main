'use client';

// Asks before unsubscribing from one feed or several: what stops, what goes with them (read marks) and what stays
// (bookmarks). Past MAX_UNDO_ENTRIES feeds it says Undo won't be offered.

import { MAX_UNDO_ENTRIES } from '@frontpage/shared';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { joinNames } from '@/lib/join-names';

interface UnsubscribeDialogProps {
    // Empty while closed.
    titles: string[];
    onConfirm: () => void;
    onCancel: () => void;
}

// Past this many feeds the dialog counts them instead of naming them.
const MAX_NAMED = 3;

export function UnsubscribeDialog({ titles, onConfirm, onCancel }: UnsubscribeDialogProps) {
    const isOne = titles.length === 1;
    const named = titles.length > MAX_NAMED ? `these ${titles.length} feeds` : joinNames(titles);

    return (
        <ConfirmDialog
            open={titles.length > 0}
            title={isOne ? `Unsubscribe from ${titles[0]}?` : `Unsubscribe from ${titles.length} feeds?`}
            confirmLabel="Unsubscribe"
            onConfirm={onConfirm}
            onCancel={onCancel}
        >
            <p>
                You&rsquo;ll stop getting new articles from {named}, and Frontpage forgets which of {isOne ? 'its' : 'their'} articles you&rsquo;ve read. Articles you bookmarked stay in your
                bookmarks.
            </p>
            {titles.length > MAX_UNDO_ENTRIES && <p className="mt-2 font-semibold">That&rsquo;s more than {MAX_UNDO_ENTRIES} feeds, so this can&rsquo;t be undone.</p>}
        </ConfirmDialog>
    );
}
