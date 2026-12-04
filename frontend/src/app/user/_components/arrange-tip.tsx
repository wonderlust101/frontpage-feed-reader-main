// On a touch screen rows draw no grip, so the first time the sidebar shows, a quiet line under the Categories label says
// how to move one, with a way to close it (arrange-tip.ts keeps it closed). Never shown with a mouse, which has a grip.

import { Icon } from '@/components/ui/icon';

export function ArrangeTip({ onClose }: { onClose: () => void }) {
    return (
        <p className="flex items-center gap-2 pl-3 text-meta text-muted pointer-fine:hidden">
            <span className="flex-1">Press and hold a row to move it, or a feed onto a category.</span>
            <button type="button" onClick={(event) => closeTip(event.currentTarget, onClose)} className="grid size-11 flex-none place-items-center rounded-toggle hover:bg-ink/6">
                <Icon name="close" size="inline" label="Close tip" />
            </button>
        </p>
    );
}

// The tip leaves the page as it closes, so focus goes on to the list's row that takes Tab (or the sort beside the label),
// rather than dropping to the page behind the drawer.
function closeTip(button: HTMLElement, onClose: () => void) {
    const list = button.closest('[data-category-list]');
    const next = list?.querySelector<HTMLElement>('a[data-row-link]:not([tabindex="-1"])') ?? list?.querySelector<HTMLElement>('button');

    onClose();
    next?.focus();
}
