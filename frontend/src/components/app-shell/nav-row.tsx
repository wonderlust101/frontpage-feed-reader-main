// The current row is tinted, bold, barred and aria-current, so the place never rests on color alone. Its `menu` sits
// beside the link; F2 calls `onRename`, or else opens it. "Saved" shows where the count goes. Names wrap to two lines
// rather than being cut, so long names that start alike stay apart; lead, count and menu keep to the first line.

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
    // A section row is the area you are in ("true"); a category or All items row is the page itself.
    ariaCurrent?: 'page' | 'true';
    count?: number | null;
    menu?: ReactNode;
    onRename?: () => void;
    saved?: boolean;
    // In a list with one tab stop (the category list), whether this row is it.
    isTabStop?: boolean;
    onFocus?: () => void;
};

export function NavRow({ href, label, lead, color, isCurrent, ariaCurrent = 'page', count, menu, onRename, saved = false, isTabStop = true, onFocus }: NavRowProps) {
    const shownCount = saved ? null : formatCount(count);

    const stateClasses = isCurrent ? 'nav-current font-bold text-ink' : 'font-medium text-ink-2 hover:bg-ink/6 hover:text-ink';
    const menuRoomClasses = menu ? 'pointer-coarse:pr-12' : '';
    const linkClasses = `relative flex min-h-11 items-start gap-3 rounded-toggle px-3 py-2.5 text-ui transition-colors duration-150 lg:min-h-10 lg:py-2 ${menuRoomClasses} ${stateClasses}`;

    // With a mouse, the menu takes the count's place while the row is hovered or focused, or its menu is open.
    const countToneClasses = isCurrent ? 'bg-ink text-ground' : 'bg-ink/8 text-ink-2';
    const countHidingClasses = menu
        ? 'pointer-fine:group-focus-within/row:invisible pointer-fine:group-hover/row:invisible pointer-fine:group-has-[:popover-open]/row:invisible'
        : '';
    // Focus lands on a row just saved, so for that moment "⋯" waits for a hover (or focus of its own) and "Saved" shows.
    const menuRevealClasses = saved
        ? 'pointer-fine:focus-within:opacity-100'
        : 'pointer-fine:group-focus-within/row:opacity-100';
    const countClasses = `ml-auto flex-none rounded-full px-2 font-display text-meta leading-6 font-semibold ${countToneClasses} ${countHidingClasses}`;

    const link = (
        <Link
            href={href}
            aria-current={isCurrent ? ariaCurrent : undefined}
            title={label}
            data-row-link
            tabIndex={isTabStop ? undefined : -1}
            onFocus={onFocus}
            aria-keyshortcuts={menu ? (onRename ? 'F2 Shift+F10' : 'Shift+F10') : undefined}
            onKeyDown={menu ? (event) => handleF2(event, onRename) : undefined}
            className={linkClasses}
            style={isCurrent ? { '--row-field': color } : undefined}
        >
            {isCurrent && <span aria-hidden="true" className="nav-marker absolute inset-y-2 left-0 w-[3px] rounded-full" />}
            <span className="flex h-6 flex-none items-center">{lead}</span>
            <span className="line-clamp-2 min-w-0 leading-6 [overflow-wrap:anywhere]">{label}</span>
            {/* With a mouse and no count, room for the menu, so a long name ends before it rather than under it. */}
            {menu && !shownCount && !saved && <span aria-hidden="true" className="ml-auto hidden w-7 flex-none pointer-fine:block lg:w-4" />}
            {saved && (
                <span aria-hidden="true" className={`ml-auto flex h-6 flex-none items-center gap-1 text-meta font-medium text-ink-2 ${menu ? 'pointer-fine:group-hover/row:invisible' : ''}`}>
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
            <div className={`absolute top-0 right-1 flex h-11 items-center lg:h-10 pointer-fine:opacity-0 pointer-fine:group-hover/row:opacity-100 pointer-fine:group-has-[:popover-open]/row:opacity-100 ${menuRevealClasses}`}>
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

// A feed's letter on its category's field, in a row's lead, where a category shows its dot.
export function FeedTile({ initial, color }: { initial: string; color: string }) {
    return (
        <span aria-hidden="true" className="fill-edge -mx-0.5 grid size-5 flex-none place-items-center rounded-tag font-display text-meta leading-none font-bold text-on-field" style={{ background: color }}>
            {initial}
        </span>
    );
}

// The hairline keeps pale fields visible.
export function FieldDot({ color }: { color: string }) {
    return <span aria-hidden="true" className="field-dot fill-edge mx-[3px] size-3 flex-none rounded-full" style={{ background: color }} />;
}
