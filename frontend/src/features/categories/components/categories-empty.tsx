// The category panel when the reader has made no categories yet. With none there is no Categories label to carry the
// "+", so `action` (a labelled New category) is the one action, here.

import type { ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';

export function CategoriesEmpty({ action }: { action?: ReactNode }) {
    return (
        <div className="mt-3 flex flex-col items-start gap-3 px-3">
            <Icon name="folder-plus" size="nav" className="text-ink-2" />
            <p className="type-title font-semibold">A clean desk</p>
            <p className="text-ui text-ink-2">Make a category to sort your feeds into piles.</p>
            {action}
        </div>
    );
}
