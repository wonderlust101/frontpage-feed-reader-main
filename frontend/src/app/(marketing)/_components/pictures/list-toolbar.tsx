// A list page's toolbar, from the reader's own pieces: the Unread filter, the layout switcher and Mark as Read.

import { PAGE_LAYOUTS, type PageLayout } from '@frontpage/shared';
import { Capsule } from '@/components/ui/capsule';
import { Icon } from '@/components/ui/icon';
import { PageRule, RULE_INK } from '@/components/ui/page-rule';
import { SEGMENT, SEGMENT_OFF, SEGMENT_ON, SEGMENTS } from '@/components/ui/segments';
import { LAYOUT_ICONS, layoutName } from '@/features/items/page-layouts';

// What the keyboard's outline steps over on its way to the list (keyboard-picture.tsx).
export type ToolbarStop = 'unread' | 'layout' | 'mark-read';

interface ListToolbarProps {
    layout: PageLayout;
    unread: number;
    focused?: ToolbarStop | null;
}

export function ListToolbar({ layout, unread, focused = null }: ListToolbarProps) {
    return (
        <div className="landing-toolbar">
            <div className="flex min-h-9 flex-wrap items-start gap-x-3.5 gap-y-2">
                <Capsule data-focused={focused === 'unread' || undefined} className="unread-capsule" field={{ color: 'var(--color-field-lemon)', onColor: 'var(--color-on-field)' }} on={false}>
                    Unread
                </Capsule>
                <div className={`${SEGMENTS} h-9!`}>
                    {PAGE_LAYOUTS.map((option) => (
                        <button key={option} type="button" data-picked={option === layout || undefined} data-focused={(option === layout && focused === 'layout') || undefined} className={`${SEGMENT} ${option === layout ? SEGMENT_ON : SEGMENT_OFF}`}>
                            <Icon name={LAYOUT_ICONS[option]} size="inline" />
                            {layoutName(option)}
                        </button>
                    ))}
                </div>
                <span data-focused={focused === 'mark-read' || undefined} className="ml-auto flex min-h-9 items-center gap-1.5 font-medium underline decoration-[1.5px] underline-offset-4">
                    <Icon name="mark-all-read" size="inline" />
                    Mark {unread} as Read
                </span>
            </div>
            <PageRule color={RULE_INK} />
        </div>
    );
}
