// The devices the reader is signed in on, read once per visit: a row signed out here stays where it is, saying so, until
// they leave (devices-row.tsx then forgets the list).

import type { Device } from '@frontpage/shared';
import { queryOptions, type QueryClient } from '@tanstack/react-query';
import { apiQuery } from '@/lib/api/browser';
import { DEVICES_KEY } from '@/lib/query/keys';

export interface ShownDevice extends Device { isSignedOut?: true }

interface ShownDevices { devices: ShownDevice[] }

export const devicesQuery = queryOptions({
    queryKey: DEVICES_KEY,
    queryFn: ({ signal }) => apiQuery<ShownDevices>('/api/devices', signal),
    staleTime: Infinity,
});

export type SignOutTarget = { id: string } | 'others';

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
