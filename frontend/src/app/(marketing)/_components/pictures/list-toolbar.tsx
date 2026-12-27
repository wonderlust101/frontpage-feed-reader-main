// A list page's toolbar, from the reader's own pieces: the Unread filter, the layout switcher and Mark as Read. Only the
// switcher can ever be used, and only one that works (layouts-picture.tsx).

import { PAGE_LAYOUTS, type PageLayout } from '@frontpage/shared';
import type { ReactNode } from 'react';
import { Capsule } from '@/components/ui/capsule';
import { Icon } from '@/components/ui/icon';
import { PageRule, RULE_INK } from '@/components/ui/page-rule';
import { SEGMENT, SEGMENT_OFF, SEGMENT_ON, SEGMENTS } from '@/components/ui/segments';
import { LAYOUT_ICONS, layoutName } from '@/features/items/page-layouts';

// What the keyboard's outline steps over on its way to the list (keyboard-picture.tsx).
export type ToolbarStop = 'unread' | 'layout' | 'mark-read';

interface ListToolbarProps {
    unread: number;
    focused?: ToolbarStop | null;
    // The layout switcher.
    children: ReactNode;
}

export function ListToolbar({ unread, focused = null, children }: ListToolbarProps) {
    return (
        <div className="landing-toolbar">
            <div className="flex min-h-9 flex-wrap items-center gap-x-3.5 gap-y-2">
                <span aria-hidden="true" inert className="contents">
                    <Capsule data-focused={focused === 'unread' || undefined} className="unread-capsule" field={{ color: 'var(--color-field-lemon)', onColor: 'var(--color-on-field)' }} on={false}>
                        Unread
                    </Capsule>
                </span>
                {children}
                <span
                    aria-hidden="true"
                    inert
                    data-focused={focused === 'mark-read' || undefined}
                    className="ml-auto flex min-h-9 items-center gap-1.5 font-medium underline decoration-[1.5px] underline-offset-4"
                >
                    <Icon name="mark-all-read" size="inline" />
                    Mark {unread} as Read
                </span>
            </div>
            <PageRule color={RULE_INK} />
        </div>
    );
}

// The switcher as a drawing, for a picture that can't be used.
export function LayoutsDrawing({ layout, isFocused }: { layout: PageLayout; isFocused: boolean }) {
    return (
        <div className={`${SEGMENTS} h-9!`}>
            {PAGE_LAYOUTS.map((option) => (
                <button
                    key={option}
                    type="button"
                    aria-pressed={option === layout}
                    data-focused={(option === layout && isFocused) || undefined}
                    className={`${SEGMENT} ${option === layout ? SEGMENT_ON : SEGMENT_OFF}`}
                >
                    <Icon name={LAYOUT_ICONS[option]} size="inline" />
                    {layoutName(option)}
                </button>
            ))}
        </div>
    );
}
