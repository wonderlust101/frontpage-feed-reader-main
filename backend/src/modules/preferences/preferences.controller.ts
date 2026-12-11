import type { PreferencesResponse } from '@frontpage/shared';
import { updatePreferencesBody } from '@frontpage/shared/requests';
import type { Database } from '../../db';
import { parseInput } from '../../lib/validation';
import { currentUser } from '../../middleware/require-auth';
import type { ApiHandler } from '../../types/api-request';
import { readPreferences, updatePreferences } from './preferences.service';

/**
 * GET /api/preferences: the reader's page layouts.
 *
 * @param db - Database to read.
 * @returns The handler; it answers with the preferences (the defaults when none are saved).
 */
export function getPreferencesController(db: Database): ApiHandler<PreferencesResponse> {
    return async (_req, res) => {
        const preferences = await readPreferences(db, currentUser(res).id);

        res.json({ preferences });
    };
}

/**
 * PATCH /api/preferences { layout?, uncategorizedLayout? }: saves the page layouts sent.
 *
 * @param db - Database to read and write.
 * @returns The handler; it answers with the preferences after the change; 400 `bad_request` for an unknown layout or
 * a body that changes nothing.
 */
export function updatePreferencesController(db: Database): ApiHandler<PreferencesResponse> {
    return async (req, res) => {
        const changes = parseInput(updatePreferencesBody, req.body);
        const preferences = await updatePreferences(db, currentUser(res).id, changes);

        res.json({ preferences });
    };
}
