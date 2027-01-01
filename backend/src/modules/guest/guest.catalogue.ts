import { inArray, sql } from 'drizzle-orm';
import type { GuestCategory } from '@frontpage/shared/catalogue';
import type { Database } from '../../db';
import { feeds, starterFeeds } from '../feeds/feeds.schema';

export interface StarterRow {
    feedId: string;
    categoryId: string;
    title: string;
    position: number;
}

export interface CatalogueSyncPlan {
    /** Catalogue feeds not stored in `feeds` yet. */
    newFeeds: { url: string; title: string }[];
    /** Starter rows to insert or change. */
    upserts: { url: string; categoryId: string; title: string; position: number }[];
    /** Starter rows whose feed left the catalogue (the feed itself stays, for 30 days if nobody follows it). */
    removals: { feedId: string; title: string }[];
}

/**
 * Works out what it takes to make `starter_feeds` match the catalogue. Feeds match by URL, whether http or https, with
 * or without `www.` and a last slash: a feed that moved between those (a permanent redirect) is stored under the new one.
 *
 * @param catalogue - The guest catalogue.
 * @param storedFeeds - Every stored feed's id and URL.
 * @param starters - The current `starter_feeds` rows.
 * @returns The feeds to add, the starter rows to insert or change, and the starter rows to remove.
 */
export function planCatalogueSync(
    catalogue: readonly GuestCategory[],
    storedFeeds: { id: string; url: string }[],
    starters: StarterRow[],
): CatalogueSyncPlan {
    const byUrl = new Map(storedFeeds.map((f) => [f.url, f]));
    const byAddress = new Map(storedFeeds.map((f) => [bareAddress(f.url), f]));
    const startersById = new Map(starters.map((s) => [s.feedId, s]));
    const starterByAddress = new Map(storedFeeds.filter((f) => startersById.has(f.id)).map((f) => [bareAddress(f.url), f]));
    const plan: CatalogueSyncPlan = { newFeeds: [], upserts: [], removals: [] };
    const keptIds = new Set<string>();

    for (const category of catalogue) {
        category.feeds.forEach((feed, position) => {
            const address = bareAddress(feed.feedUrl);
            // The one it has, before a copy a reader added under another spelling.
            const stored = starterByAddress.get(address) ?? byUrl.get(feed.feedUrl) ?? byAddress.get(address);
            const row = { url: stored?.url ?? feed.feedUrl, categoryId: category.id, title: feed.title, position };

            if (!stored) {
                plan.newFeeds.push({ url: feed.feedUrl, title: feed.title });
                plan.upserts.push(row);

                return;
            }

            keptIds.add(stored.id);

            const current = startersById.get(stored.id);

            if (!current || current.categoryId !== row.categoryId || current.title !== row.title || current.position !== position)
                plan.upserts.push(row);
        });
    }

    for (const starter of starters)
        if (!keptIds.has(starter.feedId))
            plan.removals.push({ feedId: starter.feedId, title: starter.title });

    return plan;
}

/**
 * Makes `starter_feeds` match the catalogue in one transaction: adds missing feeds (the refresher fetches them next),
 * upserts starter rows and deletes the ones that left.
 *
 * @param db - Database to write to.
 * @param catalogue - The guest catalogue.
 * @returns The plan that was applied; empty when nothing needed changing.
 */
export async function applyCatalogueSync(db: Database, catalogue: readonly GuestCategory[]): Promise<CatalogueSyncPlan> {
    return db.transaction(async (tx) => {
        const plan = planCatalogueSync(
            catalogue,
            await tx.select({ id: feeds.id, url: feeds.url }).from(feeds),
            await tx.select().from(starterFeeds),
        );

        if (plan.newFeeds.length)
            await tx.insert(feeds).values(plan.newFeeds).onConflictDoNothing();

        if (plan.upserts.length) {
            const idByUrl = new Map(
                (await tx.select({ id: feeds.id, url: feeds.url }).from(feeds)).map((f) => [f.url, f.id]),
            );
            const rows = plan.upserts.map(({ url, ...rest }) => ({ feedId: idByUrl.get(url)!, ...rest }));

            await tx
                .insert(starterFeeds)
                .values(rows)
                .onConflictDoUpdate({
                    target: starterFeeds.feedId,
                    set: {
                        categoryId: sql`excluded.category_id`,
                        title: sql`excluded.title`,
                        position: sql`excluded.position`,
                    },
                });
        }

        if (plan.removals.length)
            await tx.delete(starterFeeds).where(inArray(starterFeeds.feedId, plan.removals.map((r) => r.feedId)));

        return plan;
    });
}

/**
 * A feed URL without what a permanent redirect most often changes.
 *
 * @param url - The feed's URL.
 * @returns It without the scheme, `www.` and a last slash.
 */
function bareAddress(url: string): string {
    return url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
}
