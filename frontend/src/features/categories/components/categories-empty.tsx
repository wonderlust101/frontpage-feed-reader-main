// The category panel when the reader has made no categories yet. "+ New" beside the heading is the one action, so
// this only points at it.

import { Icon } from '@/components/ui/icon';

export function CategoriesEmpty() {
    return (
        <div className="mt-3 flex flex-col items-start gap-3 px-3">
            <Icon name="folder-plus" size="nav" className="text-ink-2" />
            <p className="type-title font-semibold">No categories yet</p>
            <p className="text-ui text-ink-2">
                Use <b>+ New</b> to group your feeds by topic.
            </p>
        </div>
    );
}
