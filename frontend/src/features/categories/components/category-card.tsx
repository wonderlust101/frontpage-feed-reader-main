'use client';

// The one layout for the category cards, "+ New" and a row's "⋯" menu: a header with the title and a close button, the
// fields, and a footer for the card's action. It sits inside a ShellMenu popover, which its close button hides.

import { MAX_CATEGORY_NAME_LENGTH } from '@frontpage/shared';
import type { MouseEvent, ReactNode } from 'react';
import { FieldDot } from '@/components/app-shell/nav-row';
import { Icon } from '@/components/ui/icon';

type CategoryCardProps = {
    title: string;
    // The field color of the category the card edits, drawn beside its name as in the panel.
    dot?: string;
    // An edited name saves as the card closes, so the close button then says so: a check, "Save and close".
    isEdited?: boolean;
    children: ReactNode;
    footer: ReactNode;
};

export function CategoryCard({ title, dot, isEdited = false, children, footer }: CategoryCardProps) {
    function close(event: MouseEvent<HTMLButtonElement>) {
        event.currentTarget.closest<HTMLElement>('[popover]')?.hidePopover();
    }

    return (
        <>
            <div className="flex items-center justify-between gap-3 border-b border-edge py-3 pr-3 pl-5">
                <p className="flex min-w-0 items-center gap-2.5 font-display text-title leading-tight font-bold tracking-[-0.02em]">
                    {dot && <FieldDot color={dot} />}
                    <span className="truncate">{title}</span>
                </p>
                <button type="button" onClick={close} className="grid size-9 flex-none place-items-center rounded-toggle text-ink-2 hover:bg-ink/6 hover:text-ink pointer-coarse:size-11">
                    {isEdited ? <Icon name="mark-read" label="Save and close" /> : <Icon name="close" label="Close" />}
                </button>
            </div>
            <div className="flex flex-col gap-4 px-5 py-4">{children}</div>
            <div className="border-t border-edge py-2.5 pr-3 pl-4">{footer}</div>
        </>
    );
}

// The Name field stops at the limit, so the count shows as it nears, before typing silently stops.
export function nameLengthHint(length: number): string | undefined {
    return length >= MAX_CATEGORY_NAME_LENGTH - 10 ? `${length} of ${MAX_CATEGORY_NAME_LENGTH} characters` : undefined;
}
