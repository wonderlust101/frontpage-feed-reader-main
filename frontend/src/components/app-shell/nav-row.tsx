// The current row is tinted, bold and has a field bar and aria-current, so the place never rests on color alone. A
// row's quick-actions `menu` sits beside the link, never inside it; F2 on the link calls `onRename`, or else opens the
// menu. A just-saved row shows "Saved" where its count goes.

import Link from 'next/link';
import type { KeyboardEvent, ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';
import { formatCount } from './nav-entries';

type NavRowProps = {
    href: string;
    label: string;
    lead: ReactNode;
    color: string;
    isCurrent: boolean;
    count?: number | null;
    menu?: ReactNode;
    onRename?: () => void;
    saved?: boolean;
    // In a list with one tab stop (the category list), whether this row is it.
    isTabStop?: boolean;
    onFocus?: () => void;
};

export function NavRow({ href, label, lead, color, isCurrent, count, menu, onRename, saved = false, isTabStop = true, onFocus }: NavRowProps) {
    const shownCount = saved ? null : formatCount(count);

    const stateClasses = isCurrent ? 'nav-current font-bold text-ink' : 'font-medium text-ink-2 hover:bg-ink/6 hover:text-ink';
    const menuRoomClasses = menu ? 'pointer-coarse:pr-12' : '';
    const linkClasses = `relative flex min-h-11 items-center gap-3 rounded-toggle px-3 text-ui transition-colors duration-150 lg:min-h-10 ${menuRoomClasses} ${stateClasses}`;

    // With a mouse, the menu takes the count's place while the row is hovered or focused, or its menu is open.
    const countToneClasses = isCurrent ? 'bg-ink text-ground' : 'bg-ink/8 text-ink-2';
    const countHidingClasses = menu
        ? 'pointer-fine:group-focus-within/row:invisible pointer-fine:group-hover/row:invisible pointer-fine:group-has-[:popover-open]/row:invisible'
        : '';
    // Focus lands on a row just saved, so for that moment "⋯" waits for a hover (or focus of its own) and "Saved" shows.
    const menuRevealClasses = saved
        ? 'pointer-fine:focus-within:opacity-100'
        : 'pointer-fine:group-focus-within/row:opacity-100';
    const countClasses = `ml-auto rounded-full px-2 font-display text-meta leading-6 font-semibold ${countToneClasses} ${countHidingClasses}`;

    const link = (
        <Link
            href={href}
            aria-current={isCurrent ? 'page' : undefined}
            title={label}
            data-row-link
            tabIndex={isTabStop ? undefined : -1}
            onFocus={onFocus}
            aria-keyshortcuts={menu ? 'F2 Shift+F10' : undefined}
            onKeyDown={menu ? (event) => handleF2(event, onRename) : undefined}
            className={linkClasses}
            style={isCurrent ? { '--row-field': color } : undefined}
        >
            {isCurrent && <span aria-hidden="true" className="nav-marker absolute inset-y-2 left-0 w-[3px] rounded-full" />}
            {lead}
            <span className="min-w-0 truncate">{label}</span>
            {/* With a mouse and no count, room for the menu, so a long name ends before it rather than under it. */}
            {menu && !shownCount && !saved && <span aria-hidden="true" className="ml-auto hidden w-7 flex-none pointer-fine:block lg:w-4" />}
            {saved && (
                <span aria-hidden="true" className={`ml-auto flex flex-none items-center gap-1 text-meta font-medium text-ink-2 ${menu ? 'pointer-fine:group-hover/row:invisible' : ''}`}>
                    <Icon name="mark-read" size="inline" />
                    Saved
                </span>
            )}
            {shownCount && (
                <span className={countClasses}>
                    {shownCount}
                    <span className="sr-only"> unread</span>
                </span>
            )}
        </Link>
    );

    if (!menu)
        return link;

    return (
        <div className="group/row relative">
            {link}
            <div className={`absolute inset-y-0 right-1 flex items-center pointer-fine:opacity-0 pointer-fine:group-hover/row:opacity-100 pointer-fine:group-has-[:popover-open]/row:opacity-100 ${menuRevealClasses}`}>
                {menu}
            </div>
        </div>
    );
}

function handleF2(event: KeyboardEvent<HTMLAnchorElement>, onRename: (() => void) | undefined) {
    if (event.key !== 'F2')
        return;

    event.preventDefault();

    if (onRename) {
        onRename();

        return;
    }

    event.currentTarget.parentElement?.querySelector<HTMLButtonElement>('[popovertarget]')?.click();
}

// The hairline keeps pale fields visible.
export function FieldDot({ color }: { color: string }) {
    return <span aria-hidden="true" className="field-dot fill-edge mx-[3px] size-3 flex-none rounded-full" style={{ background: color }} />;
}
