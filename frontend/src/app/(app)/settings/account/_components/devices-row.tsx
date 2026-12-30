'use client';

// Where the reader is signed in: a row per device, and one button for all the others. The list is read in the browser, never
// kept from an earlier visit, and a list that didn't show up is a row of the same shape with a snapped sticker.

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { FailedDeviceSticker } from '@/components/feedback/failed-rows';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { useTryAgain, type TryAgainState } from '@/components/feedback/hooks/use-try-again';
import { shortNoShow, TryAgainButton } from '@/components/feedback/try-again';
import { Button, buttonClassName } from '@/components/ui/button';
import { DEVICES_KEY } from '@/lib/query/keys';
import { useSignOutDevices } from '../_hooks/use-sign-out-devices';
import { devicesQuery, type ShownDevice } from '../_lib/devices-query';
import { BusyLabel } from './busy-label';
import { DeviceItem } from './device-item';
import { DevicesSkeleton } from './devices-skeleton';
import { LedgerListRow } from './ledger-row';
import { RowNote } from './row-note';

const ONLY_HERE = 'You’re only signed in here.';
const SIGN_OUT_FAILED = 'Couldn’t sign out your other devices';

interface DevicesRowProps {
    readerId: string;
    // Another row is saving. A password change gives this browser a new session, and a request still sent with the old one
    // would answer 401, which leaves the page.
    isLocked: boolean;
}

export function DevicesRow({ readerId, isLocked }: DevicesRowProps) {
    const client = useQueryClient();
    const { data, errorUpdatedAt, refetch } = useQuery(devicesQuery(readerId));
    // Still so while it is read again, so the loading row never comes back.
    const hasFailed = !data && errorUpdatedAt > 0;
    const retry = useTryAgain(hasFailed);
    // The failed row had the focus when it left, so the list that replaces it takes it.
    const focusOwedRef = useRef(false);

    useLayoutEffect(() => () => client.removeQueries({ queryKey: DEVICES_KEY }), [client]);

    return (
        <LedgerListRow label="Devices">
            {data ? (
                <DeviceList readerId={readerId} devices={data.devices} isLocked={isLocked} focusOwedRef={focusOwedRef} />
            ) : hasFailed ? (
                <FailedDevices retry={retry.state} isLocked={isLocked} focusOwedRef={focusOwedRef} onTryAgain={() => retry.run(refetch)} />
            ) : (
                <DevicesSkeleton />
            )}
        </LedgerListRow>
    );
}

interface DeviceListProps extends DevicesRowProps {
    devices: ShownDevice[];
    focusOwedRef: RefObject<boolean>;
}

function DeviceList({ readerId, devices, isLocked, focusOwedRef }: DeviceListProps) {
    const { announce } = useFeedbackActions();
    const { signOut, isBusy, error } = useSignOutDevices({ readerId, target: 'others', lead: SIGN_OUT_FAILED });
    const list = useRef<HTMLUListElement>(null);
    const onlyHere = useRef<HTMLParagraphElement>(null);
    const pressedWith = useRef(0);
    const left = devices.filter((device) => !device.isCurrent && !device.isSignedOut).length;
    // One other has its own button. This one still stays while it works, and with what went wrong, if a second sign-out
    // leaves only one meanwhile.
    const hasAllButton = left > 1 || (left === 1 && (isBusy || error !== null));

    useEffect(() => {
        if (focusOwedRef.current)
            list.current?.querySelector<HTMLElement>('[tabindex="-1"]')?.focus();

        focusOwedRef.current = false;
    }, [focusOwedRef]);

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
                    <DeviceItem key={device.id} readerId={readerId} device={device} order={order} isLocked={isLocked} />
                ))}
            </ul>
            <div className="mt-3 grid grid-cols-[minmax(0,1fr)] justify-items-start *:[grid-area:1/1]">
                {/* Room for either thing said here, however it wraps, so Delete account below stays put as devices are signed
                    out. Not for an error, which would leave a gap for something rare. */}
                <span aria-hidden="true" className="invisible text-ui">
                    {ONLY_HERE}
                </span>
                {devices.length > 2 && (
                    <span aria-hidden="true" className={buttonClassName('secondary', 'invisible', 'grow')}>
                        {`Sign Out ${devices.length - 1} Other Devices`}
                    </span>
                )}
                {left === 0 && (
                    <p ref={onlyHere} tabIndex={-1} className="self-center text-ui text-ink-2">
                        {ONLY_HERE}
                    </p>
                )}
                {hasAllButton && (
                    <div>
                        <Button variant="secondary" size="grow" aria-busy={isBusy || undefined} aria-disabled={isLocked || undefined} onClick={() => void pressAll()}>
                            <BusyLabel isBusy={isBusy} label={`Sign Out ${left} Other ${left === 1 ? 'Device' : 'Devices'}`} busyLabel="Signing Out…" />
                        </Button>
                        {error && (
                            <div className="mt-2">
                                <RowNote tone="error">{`${SIGN_OUT_FAILED}. ${error}`}</RowNote>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </>
    );
}

interface FailedDevicesProps {
    retry: TryAgainState;
    isLocked: boolean;
    focusOwedRef: RefObject<boolean>;
    onTryAgain: () => void;
}

function FailedDevices({ retry, isLocked, focusOwedRef, onTryAgain }: FailedDevicesProps) {
    const { failedTries, lastTriedAt, isBusy } = retry;
    const row = useRef<HTMLDivElement>(null);

    // As it leaves, while its button still has the focus.
    useLayoutEffect(() => {
        const node = row.current;

        return () => {
            focusOwedRef.current = node?.contains(document.activeElement) ?? false;
        };
    }, [focusOwedRef]);

    return (
        <div ref={row} className="device">
            <FailedDeviceSticker isTrying={isBusy} />
            <div role="alert" className="min-w-0">
                <p className="text-ui font-semibold">Your devices</p>
                <RowNote tone="error">{lastTriedAt ? shortNoShow(failedTries, lastTriedAt.toLocaleTimeString(undefined, { timeStyle: 'short' })) : 'Didn’t show up'}</RowNote>
            </div>
            <TryAgainButton variant="secondary" isBusy={isBusy} isWaiting={isLocked} onTryAgain={onTryAgain} />
        </div>
    );
}
