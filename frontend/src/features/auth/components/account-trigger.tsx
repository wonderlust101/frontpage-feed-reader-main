// The account menu's avatar button: the avatar alone in the header (named by an sr-only label), a full row with title
// and subtitle in the drawer.

import type { ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';

interface AccountTriggerProps {
    avatar: ReactNode;
    title: string;
    subtitle: string;
    label: string;
    rowLabelSuffix: string;
}

export const ACCOUNT_TRIGGER_CLASSES =
    'group relative flex items-center gap-3 rounded-control p-1 text-left transition-colors duration-150 hover:bg-ink/6 in-data-[account=row]:w-full in-data-[account=row]:p-2';

export function AccountTrigger({ avatar, title, subtitle, label, rowLabelSuffix }: AccountTriggerProps) {
    return (
        <>
            {avatar}
            <span className="hidden min-w-0 in-data-[account=row]:block">
                <span dir="auto" className="block truncate text-left text-ui font-semibold">{title}</span>
                <span className="block truncate text-meta text-muted">{subtitle}</span>
            </span>
            <span className="sr-only in-data-[account=row]:hidden">{label}</span>
            <span className="sr-only hidden in-data-[account=row]:block">{rowLabelSuffix}</span>
            {/* In the drawer's row, a chevron pointing where its menu opens (up), like the locked rows' chevrons. */}
            <Icon name="expand" size="inline" className="ml-auto hidden flex-none rotate-180 text-ink-2 in-data-[account=row]:block" />
        </>
    );
}
