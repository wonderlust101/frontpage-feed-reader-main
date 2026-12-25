// The Unread filter with nothing left: a small celebration, what to read next, and the way back to the read articles.

import type { Route } from 'next';
import Link from 'next/link';
import { Decal, field } from '@/components/feedback/decal';
import { buttonClassName } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';

export interface NextUp { name: string; href: Route; unread: string }

interface ListAllReadProps {
    // The list's name; null when nothing anywhere is unread.
    name: string | null;
    nextUp?: NextUp;
    // Turns the Unread filter off.
    onShowAll?: () => void;
}

// Each sticker's place on a narrow page, then on a wide one.
const PARTY = [
    { icon: 'caught-up', field: field('tangerine'), tilt: -9, drift: ['-7px', '5px'], className: '@max-[14em]/empty:hidden top-9 left-29.5 size-29 rounded-full @min-[47.5rem]/empty:top-28 @min-[47.5rem]/empty:right-37.5 @min-[47.5rem]/empty:size-47.5' },
    { icon: 'feed', field: field('sky'), tilt: 8, drift: ['6px', '6px'], className: 'top-5 left-6.5 size-19.5 rounded-full @min-[47.5rem]/empty:right-75 @min-[47.5rem]/empty:size-32' },
    { icon: 'mark-read', field: field('leaf'), tilt: -12, drift: ['7px', '-5px'], className: 'top-26 left-3.5 size-15.5 rounded-[20%] @min-[47.5rem]/empty:top-65.5 @min-[47.5rem]/empty:right-83.5 @min-[47.5rem]/empty:size-24.5' },
    { icon: 'article', field: field('lilac'), tilt: 11, drift: ['-5px', '7px'], className: '@max-[21em]/empty:hidden top-3.5 left-61.5 size-21 rounded-[20%] @min-[47.5rem]/empty:top-5.5 @min-[47.5rem]/empty:right-11 @min-[47.5rem]/empty:size-29.5' },
    { icon: undefined, field: field('lemon'), tilt: -8, drift: ['-6px', '-5px'], className: '@max-[21em]/empty:hidden top-28.5 left-60 h-10 w-26 rounded-full @min-[47.5rem]/empty:top-72 @min-[47.5rem]/empty:right-1 @min-[47.5rem]/empty:h-14.5 @min-[47.5rem]/empty:w-37.5' },
    { icon: 'website', field: field('rose'), tilt: 7, drift: ['-7px', '0px'], className: 'top-44 right-5 size-21 rounded-full @max-[47.5rem]/empty:hidden' },
] as const;

export function ListAllRead({ name, nextUp, onShowAll }: ListAllReadProps) {
    return (
        <div className="@container/empty">
            <div className="sticker-field relative overflow-clip pb-6 pt-45 @min-[23em]/empty:px-2 @min-[47.5rem]/empty:min-h-110 @min-[47.5rem]/empty:pt-23">
                <div aria-hidden="true">
                    {PARTY.map(({ className, drift, ...decal }) => (
                        <Decal key={decal.field} {...decal} drift={[...drift]} className={`border-3 @min-[47.5rem]/empty:left-auto ${className}`} />
                    ))}
                </div>
                <div className="relative @min-[47.5rem]/empty:max-w-[min(25rem,calc(100%-27.5rem))]">
                    <h2 className="type-state-page text-balance wrap-anywhere">{name === null ? 'You’ve Read Everything' : `${name} Is All Read`}</h2>
                    <p className="mt-2 text-ui text-balance text-ink-2">
                        {nextUp ? `Next up: ${nextUp.name}, with ${nextUp.unread} unread.` : 'New articles will show up here. We check about every 15 minutes.'}
                    </p>
                    <div className="mt-4.5 flex flex-wrap items-center gap-x-5.5 gap-y-1.5">
                        {nextUp && (
                            <Link href={nextUp.href} className={buttonClassName('primary', 'justify-center text-center wrap-anywhere max-sm:w-full', 'grow')}>
                                Read {nextUp.name}
                                <Icon name="forward" size="action" />
                            </Link>
                        )}
                        {onShowAll && (
                            <button type="button" onClick={onShowAll} className={buttonClassName('quiet')}>
                                Show Read Articles
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
