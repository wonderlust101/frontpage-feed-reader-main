import { eq, sql } from 'drizzle-orm';
import type { Preferences, UpdatePreferencesRequest } from '@frontpage/shared';
import type { Database } from '../../db';
import { userPreferences } from './preferences.schema';

const PREFERENCES_COLUMNS = { layout: userPreferences.layout, uncategorizedLayout: userPreferences.uncategorizedLayout, seen: userPreferences.seen };

type PreferencesRow = Pick<typeof userPreferences.$inferSelect, keyof typeof PREFERENCES_COLUMNS>;

/**
 * The reader's saved page layouts and the hints they have seen.
 *
 * @param db - Database to read.
 * @param userId - The signed-in reader.
 * @returns Their preferences; the defaults (`list`, not picked, no Uncategorized override, nothing seen) when they have
 * no row yet.
 */
export async function readPreferences(db: Database, userId: string): Promise<Preferences> {
    const [row] = await db.select(PREFERENCES_COLUMNS).from(userPreferences).where(eq(userPreferences.userId, userId));

    return toPreferences(row ?? { layout: null, uncategorizedLayout: null, seen: [] });
}

/**
 * Saves the layouts the request sends, leaving the other one as it was, and adds its hints to those seen.
 *
 * @remarks One upsert that sets only the sent fields and appends to `seen` in SQL, so two tabs saving at once never
 * overwrite each other.
 * @param db - Database to write.
 * @param userId - The signed-in reader.
 * @param changes - The layouts to change (`uncategorizedLayout: null` clears the override) and hints to add to `seen`.
 * @returns Their preferences after the change.
 */
export async function updatePreferences(db: Database, userId: string, changes: UpdatePreferencesRequest): Promise<Preferences> {
    const seen = changes.seen && sql`${userPreferences.seen} || array(select unnest(excluded.seen) except select unnest(${userPreferences.seen}))`;

    const [row] = await db
        .insert(userPreferences)
        .values({ userId, ...changes })
        .onConflictDoUpdate({ target: userPreferences.userId, set: { ...changes, seen } })
        .returning(PREFERENCES_COLUMNS);

    return toPreferences(row!);
}

/**
 * The stored row as the API answers it: an unpicked layout reads as `list`.
 *
 * @param row - The reader's columns.
 * @returns Their preferences.
 */
function toPreferences(row: PreferencesRow): Preferences {
    return { ...row, layout: row.layout ?? 'list', isLayoutPicked: row.layout !== null };
}
