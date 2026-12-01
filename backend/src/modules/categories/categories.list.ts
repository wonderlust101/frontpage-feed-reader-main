// The reader's categories with unread counts, counted by countItems so the sidebar and the lists never disagree. Kept out
// of categories.service.ts because items.service imports that file: importing items.service there would make a cycle.

import { eq } from 'drizzle-orm';
import type { CategoryListResponse } from '@frontpage/shared';
import type { Database } from '../../db';
import { countItems } from '../items/items.service';
import { categories } from './categories.schema';
import { CATEGORY_COLUMNS } from './categories.service';

// In sidebar order. A category created between the two queries has no count yet and shows 0.
export async function listCategories(db: Database, userId: string): Promise<CategoryListResponse> {
    const [counts, rows] = await Promise.all([
        countItems(db, userId),
        db.select(CATEGORY_COLUMNS).from(categories).where(eq(categories.userId, userId)).orderBy(categories.position, categories.id),
    ]);

    const unreadByCategory = new Map(counts.categories.map((count) => [count.categoryId, count.unread]));
    const uncategorizedUnread = unreadByCategory.get(null);

    return {
        categories: rows.map((category) => ({ ...category, unread: unreadByCategory.get(category.id) ?? 0 })),
        uncategorized: uncategorizedUnread === undefined ? null : { unread: uncategorizedUnread },
        feeds: counts.feeds.map(({ feedId, unread }) => ({ feedId, unread })),
        unreadTotal: counts.total.unread,
        itemTotal: counts.total.items,
    };
}
