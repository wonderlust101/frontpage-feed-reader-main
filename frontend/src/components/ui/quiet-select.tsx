// A native <select> that reads as plain text in a table cell: its outline and ▾ show only on hover or focus, so a column
// of them stays calm. `label` names it for screen readers, since the column heading isn't its label; `lead` sits before
// the value (a category's dot).

import type { ComponentProps, ReactNode } from 'react';
import { Icon } from './icon';

type QuietSelectProps = Omit<ComponentProps<'select'>, 'aria-label'> & {
    label: string;
    lead?: ReactNode;
};

export function QuietSelect({ label, lead, className = '', children, ...selectProps }: QuietSelectProps) {
    return (
        <span className={`group/quiet relative inline-flex max-w-full min-w-0 items-center ${className}`}>
            {lead && <span className="pointer-events-none absolute left-2.5 flex">{lead}</span>}
            <select
                aria-label={label}
                className={`h-9 w-full min-w-0 cursor-pointer appearance-none truncate rounded-toggle border-[1.5px] border-transparent bg-transparent pr-8 text-ui text-ink hover:border-control-edge focus-visible:border-control-edge disabled:cursor-not-allowed disabled:opacity-40 ${lead ? 'pl-7' : 'pl-2.5'}`}
                {...selectProps}
            >
                {children}
            </select>
            <Icon
                name="expand"
                size="inline"
                className="pointer-events-none absolute right-2.5 opacity-0 group-focus-within/quiet:opacity-100 group-hover/quiet:opacity-100 pointer-coarse:opacity-100"
            />
        </span>
    );
}
