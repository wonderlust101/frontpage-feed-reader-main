// The devices the reader is signed in on, read once per visit: a row signed out here stays where it is, saying so, until
// they leave (devices-row.tsx then forgets the list).

import type { Device } from '@frontpage/shared';
import { queryOptions, type QueryClient } from '@tanstack/react-query';
import { apiQuery } from '@/lib/api/browser';
import { DEVICES_KEY } from '@/lib/query/keys';

export interface ShownDevice extends Device { isSignedOut?: true }

interface ShownDevices { devices: ShownDevice[] }

// Every request says whose devices the page shows: once somebody else has signed in, in another tab, the API answers 401
// instead of listing, or signing out, theirs. `id`: one device, else all of them.
export function devicesPath(readerId: string, id?: string): string {
    return `/api/devices${id ? `/${id}` : ''}?reader=${readerId}`;
}

export function devicesQuery(readerId: string) {
    return queryOptions({
        queryKey: DEVICES_KEY,
        queryFn: ({ signal }) => apiQuery<ShownDevices>(devicesPath(readerId), signal),
        staleTime: Infinity,
        // Offline it fails at once instead of waiting, still loading, for the connection.
        networkMode: 'always',
    });
}

export type SignOutTarget = { id: string } | 'others';

// By another button, or a password change, while its own request was still on its way.
export function isSignedOut(client: QueryClient, id: string): boolean {
    return client.getQueryData<ShownDevices>(DEVICES_KEY)?.devices.some((device) => device.id === id && device.isSignedOut) ?? false;
}

// The API has signed these out. A list still on its way may have been read before that, so it is asked for again.
export function markSignedOut(client: QueryClient, target: SignOutTarget): void {
    if (!client.getQueryData<ShownDevices>(DEVICES_KEY)) {
        void client.resetQueries({ queryKey: DEVICES_KEY });

        return;
    }

    client.setQueryData<ShownDevices>(DEVICES_KEY, (list) => list && {
        devices: list.devices.map((device) => (!device.isCurrent && (target === 'others' || target.id === device.id) ? { ...device, isSignedOut: true } : device)),
    });
}
