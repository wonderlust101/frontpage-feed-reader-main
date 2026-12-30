'use client';

// One signed-in device. Signed out, it keeps its place and height until the reader leaves: its sticker peels off its slot,
// and the line under its name says so over its facts, which stay unseen, as its button does.

import { useEffect, useId, useLayoutEffect, useRef } from 'react';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { Button } from '@/components/ui/button';
import { DeviceSticker } from '@/components/ui/device-sticker';
import { Icon } from '@/components/ui/icon';
import { useSignOutDevices } from '../_hooks/use-sign-out-devices';
import type { ShownDevice } from '../_lib/devices-query';
import { peelOff } from '../_lib/sticker-motion';
import { RowNote } from './row-note';

interface DeviceItemProps {
    readerId: string;
    device: ShownDevice;
    order: number;
    isLocked: boolean;
}

// Signed out together, the stickers leave one after another; past the fifth they go with it, so a long list doesn't drag.
const PEEL_GAP_MS = 60;
const MAX_PEEL_GAPS = 4;

export function DeviceItem({ readerId, device, order, isLocked }: DeviceItemProps) {
    const name = device.name ?? 'Unknown device';
    const { announce } = useFeedbackActions();
    const { signOut, isBusy, error } = useSignOutDevices({ readerId, target: { id: device.id }, lead: `Couldn’t sign out ${name}` });
    const factsId = useId();
    const row = useRef<HTMLLIElement>(null);
    const words = useRef<HTMLDivElement>(null);
    const face = useRef<HTMLSpanElement>(null);
    // Its own button was pressed, rather than all of them or a password change signing it out.
    const wasPressed = useRef(false);
    const isGone = device.isSignedOut ?? false;
    const wasGone = useRef(isGone);

    useLayoutEffect(() => {
        if (isGone && !wasGone.current && face.current)
            peelOff(face.current, wasPressed.current ? 0 : Math.min(order - 1, MAX_PEEL_GAPS) * PEEL_GAP_MS);

        wasGone.current = isGone;
    }, [isGone, order]);

    // Its button is unseen now, so focus on it, whoever signed the device out, moves to the words. Focus that has moved on
    // stays there, and the outcome is said aloud.
    useEffect(() => {
        if (!isGone)
            return;

        const focused = document.activeElement;

        if (row.current?.contains(focused) || (wasPressed.current && focused === document.body))
            words.current?.focus();
        else if (wasPressed.current)
            announce(`Signed out ${name}.`);

        wasPressed.current = false;
    }, [isGone, name, announce]);

    async function press() {
        if (isBusy || isLocked || isGone)
            return;

        wasPressed.current = true;

        if (!(await signOut()))
            wasPressed.current = false;
    }

    return (
        <li ref={row} className="device">
            <DeviceSticker kind={device.kind} order={order} isGone={isGone} faceRef={face} />
            <div ref={words} tabIndex={-1} className="min-w-0 wrap-anywhere">
                <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-ui font-semibold">
                    {name}
                    {device.isCurrent && <span className="rounded-tag bg-ground-2 px-2 py-px text-meta">This device</span>}
                </p>
                <div className="grid *:[grid-area:1/1]">
                    <Facts id={factsId} device={device} className={isGone ? 'invisible' : ''} />
                    {isGone && <RowNote>Signed out just now</RowNote>}
                </div>
                {error && !isGone && <RowNote tone="error">{`Couldn’t sign out. ${error}`}</RowNote>}
            </div>
            {!device.isCurrent && (
                <Button variant="secondary" size="grow" className={isGone ? 'invisible' : ''} aria-describedby={factsId} aria-busy={isBusy || undefined} aria-disabled={isLocked || undefined} onClick={() => void press()}>
                    {/* The spinner takes the label's place: a second label would widen every row's button. */}
                    <span className="grid items-center justify-items-center">
                        <span aria-hidden={isBusy || undefined} className={`col-start-1 row-start-1 ${isBusy ? 'invisible' : ''}`}>
                            Sign Out
                        </span>
                        {isBusy && (
                            <span className="col-start-1 row-start-1">
                                <Icon name="loading" className="motion-safe:animate-spin" />
                                <span className="sr-only">Signing Out…</span>
                            </span>
                        )}
                    </span>
                    <span className="sr-only">{` ${name}`}</span>
                </Button>
            )}
        </li>
    );
}

// Side by side while there is room, else one under the other, without the dot.
function Facts({ id, device, className }: { id: string; device: ShownDevice; className: string }) {
    const active = !device.isCurrent && `Active around ${dayOf(device.lastActiveAt)}`;
    // The day too: two of the same kind, from one place, are told apart by it.
    const from = `Signed in ${dayOf(device.signedInAt)}${device.ipAddress ? ` from ${device.ipAddress}` : ''}`;

    return (
        <p id={id} className={`text-meta text-muted ${className}`}>
            {active && <span className="@max-[34em]:block">{active}</span>}
            {/* The spaces are outside the dot, or a screen reader would run the two together. */}
            {active && (
                <>
                    {' '}
                    <span aria-hidden="true" className="@max-[34em]:hidden">
                        ·
                    </span>
                    {' '}
                </>
            )}
            <span className="@max-[34em]:block">{from}</span>
        </p>
    );
}

// "Dec 3", with its year when that isn't this one.
function dayOf(time: string): string {
    const date = new Date(time);

    return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
}
