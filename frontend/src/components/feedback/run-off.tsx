// The run-off pile: about eight die-cut decals running off an area's edges, three on a narrow one. Shared by the empty
// states where you act and the error pages; pure markup, so a page that is itself an error can carry it.

import type { ReactNode } from 'react';
import { Stickers, type Sticker } from '@/components/brand/stickers';

export const field = (name: string) => `var(--color-field-${name})`;
const PAPER = 'var(--color-paper)';

// Decals run off the area's edges and are clipped by it, so nothing scrolls sideways. Their edge contrasts the ground:
// ink in light, paper in dark.
export const FIELD = 'sticker-field relative flex flex-col overflow-clip [--sticker-edge-color:light-dark(var(--color-on-field),var(--color-paper))]';
export const RUN_OFF_ROOM = 'px-6 py-18 @min-[47.5rem]:min-h-[26.25rem] @min-[47.5rem]:justify-center @min-[47.5rem]:p-14';
export const MESSAGE = 'relative flex max-w-[26rem] flex-col items-start gap-3 text-left';

// The run-off pile: about eight big decals, never Lemon (the "New!" square is paper). Phones and a narrow empty area get
// the mini run-off, three decals at about 60% tucked into the corners. Both ask the outer box (empty), as the room's size
// does: the field is a container too, but its padding makes it 7rem narrower.
export const RUN_OFF: Sticker[] = [
    { shape: 'circle', field: field('coral'), icon: 'feed', size: '11.875rem', x: '84%', y: '-4.375rem', tilt: 12, drift: ['-6px', '5px'] },
    { shape: 'pill', field: field('aqua'), icon: 'website', label: 'Any website', size: '1.375rem', x: '52%', y: '2.5rem', tilt: -6, drift: ['7px', '-3px'] },
    { shape: 'square', field: field('leaf'), icon: 'add-feed', size: '8.125rem', x: '88%', y: '10.625rem', tilt: -8, drift: ['-4px', '-7px'] },
    { shape: 'pill', field: field('sky'), icon: 'newsletter', label: 'Newsletters', size: '1.25rem', x: '58%', y: '15.625rem', tilt: 5, drift: ['5px', '6px'] },
    { shape: 'circle', field: field('tangerine'), icon: 'caught-up', size: '14.375rem', x: '70%', y: '20rem', tilt: 10, drift: ['-8px', '-4px'] },
    { shape: 'square', field: PAPER, label: 'New!', size: '5.75rem', x: '46%', y: '22.5rem', tilt: -9, drift: ['4px', '-6px'] },
    { shape: 'circle', field: field('rose'), icon: 'mark-unread', size: '7.5rem', x: '-2.5rem', y: '21.875rem', tilt: 6, drift: ['9px', '3px'] },
    { shape: 'circle', field: field('sky'), icon: 'refresh', size: '4.375rem', x: '74%', y: '8.125rem', tilt: -12, drift: ['-5px', '8px'] },
];

export const MINI_RUN_OFF: Sticker[] = [
    { shape: 'circle', field: field('coral'), icon: 'feed', size: '4.875rem', x: '-1.625rem', y: '-1.875rem', tilt: 12, drift: ['6px', '5px'] },
    { shape: 'pill', field: field('aqua'), icon: 'website', label: 'Any website', size: '1rem', x: 'calc(100% - 9rem)', y: '0.875rem', tilt: -6, drift: ['-7px', '4px'] },
    { shape: 'square', field: field('leaf'), icon: 'add-feed', size: '5.375rem', x: 'calc(100% - 3.625rem)', y: 'calc(100% - 3.875rem)', tilt: -8, drift: ['-5px', '-6px'] },
];

// The run-off with a message of its own, for an empty state where you act outside the article lists (Settings with no
// feeds or categories), whose action is already on its page.
interface RunOffEmptyProps {
    children: ReactNode;
    // The area's padding and height, for a page that needs its own (an error page keeps Try again above a phone's fold).
    room?: string;
    // The decals, for a page whose message needs them placed apart (an error page's taller copy).
    pile?: { wide: Sticker[]; mini: Sticker[] };
    // false: the decals are simply there, for a page drawn again in place (an error page after a failed retry).
    arrive?: boolean;
}

export function RunOffEmpty({ children, room = RUN_OFF_ROOM, pile = { wide: RUN_OFF, mini: MINI_RUN_OFF }, arrive = true }: RunOffEmptyProps) {
    const arrival = arrive ? 'stickers-arrive' : '';

    return (
        <div className="@container/empty">
            <div className={`${FIELD} ${room}`}>
                <Stickers stickers={pile.wide} className={`${arrival} @max-[47.5rem]/empty:hidden`} />
                <Stickers stickers={pile.mini} className={`${arrival} @min-[47.5rem]/empty:hidden`} />
                <div className={MESSAGE}>{children}</div>
            </div>
        </div>
    );
}
