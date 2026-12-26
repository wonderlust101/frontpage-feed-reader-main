// A list page's toolbar, from the reader's own pieces: the Unread filter, the layout switcher and Mark as Read.

import { PAGE_LAYOUTS, type PageLayout } from '@frontpage/shared';
import { Capsule } from '@/components/ui/capsule';
import { Icon } from '@/components/ui/icon';
import { PageRule, RULE_INK } from '@/components/ui/page-rule';
import { SEGMENT, SEGMENT_OFF, SEGMENT_ON, SEGMENTS } from '@/components/ui/segments';
import { LAYOUT_ICONS, layoutName } from '@/features/items/page-layouts';

export function ListToolbar({ layout, unread }: { layout: PageLayout; unread: number }) {
    return (
        <div className="landing-toolbar">
            <div className="flex min-h-9 flex-wrap items-start gap-x-3.5 gap-y-2">
                <Capsule className="unread-capsule" field={{ color: 'var(--color-field-lemon)', onColor: 'var(--color-on-field)' }} on={false}>
                    Unread
                </Capsule>
                <div className={`${SEGMENTS} h-9!`}>
                    {PAGE_LAYOUTS.map((option) => (
                        <button key={option} type="button" className={`${SEGMENT} ${option === layout ? SEGMENT_ON : SEGMENT_OFF}`}>
                            <Icon name={LAYOUT_ICONS[option]} size="inline" />
                            {layoutName(option)}
                        </button>
                    ))}
                </div>
                <span className="ml-auto flex min-h-9 items-center gap-1.5 font-medium underline decoration-[1.5px] underline-offset-4">
                    <Icon name="mark-all-read" size="inline" />
                    Mark {unread} as Read
                </span>
            </div>
            <PageRule color={RULE_INK} />
        </div>
    );
}
