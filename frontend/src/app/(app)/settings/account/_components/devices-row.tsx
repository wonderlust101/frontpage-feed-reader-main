'use client';

// Where the reader is signed in: a row per device, and one button for all the others. The list is read in the browser, never
// kept from an earlier visit, and a list that didn't show up is a row of the same shape with a snapped sticker.

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { FailedDeviceSticker } from '@/components/feedback/failed-rows';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { useTryAgain, type TryAgainState } from '@/components/feedback/hooks/use-try-again';
import { shortNoShow, TryAgainButton } from '@/components/feedback/try-again';
import { Button } from '@/components/ui/button';
import { DEVICES_KEY } from '@/lib/query/keys';
import { useSignOutDevices } from '../_hooks/use-sign-out-devices';
import { devicesQuery, type ShownDevice } from '../_lib/devices-query';
import { BusyLabel } from './busy-label';
import { DeviceItem } from './device-item';
import { DevicesSkeleton } from './devices-skeleton';
import { LedgerListRow } from './ledger-row';
import { RowNote } from './row-note';

// `isLocked`: the password is being changed, which gives this browser a new session. A request sent with the old one
// would answer 401 and sign the reader out.
export function DevicesRow({ isLocked }: { isLocked: boolean }) {
    const client = useQueryClient();
    const { data, errorUpdatedAt, refetch } = useQuery(devicesQuery);
    // Still so while it is read again, so the loading row never comes back.
    const hasFailed = !data && errorUpdatedAt > 0;
    const retry = useTryAgain(hasFailed);

    useLayoutEffect(() => () => client.removeQueries({ queryKey: DEVICES_KEY }), [client]);

    return (
        <LedgerListRow label="Devices">
            {data ? (
                <DeviceList devices={data.devices} isLocked={isLocked} takesFocus={retry.state.isBusy} />
            ) : hasFailed ? (
                <FailedDevices retry={retry.state} isLocked={isLocked} onTryAgain={() => retry.run(refetch)} />
            ) : (
                <DevicesSkeleton />
            )}
        </LedgerListRow>
    );
}

// `takesFocus`: it came with a Try Again, whose button went with the error.
function DeviceList({ devices, isLocked, takesFocus }: { devices: ShownDevice[]; isLocked: boolean; takesFocus: boolean }) {
    const { announce } = useFeedbackActions();
    const { signOut, isBusy, error } = useSignOutDevices('others', 'Couldn’t sign them out');
    const list = useRef<HTMLUListElement>(null);
    const onlyHere = useRef<HTMLParagraphElement>(null);
    const comesWithFocus = useRef(takesFocus);
    const pressedWith = useRef(0);
    const left = devices.filter((device) => !device.isCurrent && !device.isSignedOut).length;

    useEffect(() => {
        if (comesWithFocus.current && document.activeElement === document.body)
            list.current?.querySelector<HTMLElement>('[tabindex="-1"]')?.focus();

        comesWithFocus.current = false;
    }, []);

    useEffect(() => {
        if (left > 0 || pressedWith.current === 0)
            return;

        if (document.activeElement === document.body)
            onlyHere.current?.focus();
        else
            announce(`Signed out ${pressedWith.current} other devices.`);

        pressedWith.current = 0;
    }, [left, announce]);

    async function pressAll() {
        if (isBusy || isLocked)
            return;

        pressedWith.current = left;

        if (!(await signOut()))
            pressedWith.current = 0;
    }

    return (
        <>
            <ul ref={list}>
                {devices.map((device, order) => (
                    <DeviceItem key={device.id} device={device} order={order} isLocked={isLocked} />
                ))}
            </ul>
            {left === 0 && (
                <p ref={onlyHere} tabIndex={-1} className="mt-3 text-ui text-ink-2">
                    You’re only signed in here.
                </p>
            )}
            {left > 1 && (
                <div className="mt-3">
                    <Button variant="secondary" size="grow" aria-busy={isBusy || undefined} aria-disabled={isLocked || undefined} onClick={() => void pressAll()}>
                        <BusyLabel isBusy={isBusy} label={`Sign Out ${left} Other Devices`} busyLabel="Signing Out…" />
                    </Button>
                    {error && (
                        <div className="mt-2">
                            <RowNote tone="error">{`Couldn’t sign them out. ${error}`}</RowNote>
                        </div>
                    )}
                </div>
            )}
        </>
    );
}

function FailedDevices({ retry, isLocked, onTryAgain }: { retry: TryAgainState; isLocked: boolean; onTryAgain: () => void }) {
    const { failedTries, lastTriedAt, isBusy } = retry;

    return (
        <div className="device">
            <FailedDeviceSticker isTrying={isBusy} />
            <div role="alert" className="min-w-0">
                <p className="text-ui font-semibold">Your devices</p>
                <RowNote tone="error">{lastTriedAt ? shortNoShow(failedTries, lastTriedAt.toLocaleTimeString(undefined, { timeStyle: 'short' })) : 'Didn’t show up'}</RowNote>
            </div>
            <TryAgainButton variant="secondary" isBusy={isBusy} isWaiting={isLocked} onTryAgain={onTryAgain} />
        </div>
    );
}
