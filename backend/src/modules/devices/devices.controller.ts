import type { DeviceListResponse } from '@frontpage/shared';
import type { Database } from '../../db';
import { currentSessionId, currentUser } from '../../middleware/require-auth';
import type { ApiHandler } from '../../types/api-request';
import { listDevices, signOutDevice, signOutOtherDevices } from './devices.service';
import { parseDeviceId } from './devices.validation';

/**
 * GET /api/devices: where the reader is signed in.
 *
 * @param db - Database to read.
 * @returns The handler; it answers with the devices, this one first.
 */
export function listDevicesController(db: Database): ApiHandler<DeviceListResponse> {
    return async (_req, res) => {
        const devices = await listDevices(db, currentUser(res).id, currentSessionId(res));

        res.json({ devices });
    };
}

/**
 * DELETE /api/devices/:id: signs one other device out.
 *
 * @param db - Database to write.
 * @returns The handler; it answers with 204 and no body; 404 `device_not_found` when it isn't another device of theirs.
 */
export function signOutDeviceController(db: Database): ApiHandler<void, { id: string }> {
    return async (req, res) => {
        await signOutDevice(db, currentUser(res).id, currentSessionId(res), parseDeviceId(req.params.id));
        res.status(204).end();
    };
}

/**
 * DELETE /api/devices: signs every device out but this one.
 *
 * @param db - Database to write.
 * @returns The handler; it answers with 204 and no body, also when there was no other device.
 */
export function signOutOtherDevicesController(db: Database): ApiHandler<void> {
    return async (_req, res) => {
        await signOutOtherDevices(db, currentUser(res).id, currentSessionId(res));
        res.status(204).end();
    };
}
