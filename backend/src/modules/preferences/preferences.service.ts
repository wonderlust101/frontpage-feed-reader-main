import { eq } from 'drizzle-orm';
import type { Preferences, UpdatePreferencesRequest } from '@frontpage/shared';
import type { Database } from '../../db';
import { userPreferences } from './preferences.schema';

const PREFERENCES_COLUMNS = { layout: userPreferences.layout, uncategorizedLayout: userPreferences.uncategorizedLayout };

/**
 * The reader's saved page layouts.
 *
 * @param db - Database to read.
 * @param userId - The signed-in reader.
 * @returns Their layouts; the column defaults (`list`, no Uncategorized override) when they have no row yet.
 */
export async function readPreferences(db: Database, userId: string): Promise<Preferences> {
    const [row] = await db.select(PREFERENCES_COLUMNS).from(userPreferences).where(eq(userPreferences.userId, userId));

    return row ?? { layout: 'list', uncategorizedLayout: null };
}

/**
 * Saves the layouts the request sends and leaves the other one as it was.
 *
 * @remarks One upsert that sets only the sent fields, so two tabs saving different fields never overwrite each other.
 * @param db - Database to write.
 * @param userId - The signed-in reader.
 * @param changes - The layouts to change; `uncategorizedLayout: null` clears the override.
 * @returns Their layouts after the change.
 */
export async function updatePreferences(db: Database, userId: string, changes: UpdatePreferencesRequest): Promise<Preferences> {
    const [row] = await db
        .insert(userPreferences)
        .values({ userId, ...changes })
        .onConflictDoUpdate({ target: userPreferences.userId, set: changes })
        .returning(PREFERENCES_COLUMNS);

    return row!;
}
