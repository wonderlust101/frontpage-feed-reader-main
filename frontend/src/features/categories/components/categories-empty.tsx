// The category panel when the reader has made no categories yet. With none there is no Categories label to carry the
// "+", so `action` (a labelled New category) is the one action, here.

import type { ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';

export function CategoriesEmpty({ action }: { action?: ReactNode }) {
    return (
        <div className="mt-3 flex flex-col items-start gap-3 px-3">
            <Icon name="folder-plus" size="nav" className="text-ink-2" />
            <p className="type-title font-semibold">No categories yet</p>
            <p className="text-ui text-ink-2">Group your feeds by topic.</p>
            {action}
        </div>
    );
}
