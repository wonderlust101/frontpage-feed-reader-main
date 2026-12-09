import type {
    ItemCountsResponse,
    ItemListResponse,
    ItemResponse,
    MarkAllReadResponse,
    MarkItemsReadResponse,
    UndoMarkAllReadResponse,
} from '@frontpage/shared';
import { markItemsReadBody, readUndoBody } from '@frontpage/shared/requests';
import type { Database } from '../../db';
import { parseInput, requireId } from '../../lib/validation';
import { currentUser } from '../../middleware/require-auth';
import type { ApiHandler } from '../../types/api-request';
import { countItems } from './items.queries';
import { markAllRead, setItemsRead, undoMarkAllRead } from './items.read-state';
import { getItem, listItems } from './items.service';
import { parseItemListQuery, parseItemScopeQuery, parseMarkAllRead } from './items.validation';

/**
 * GET /api/items?feed=|category=&unread=&order=&limit=&cursor=: one page of the signed-in reader's items.
 *
 * @param db - Database to read and write.
 * @returns The handler; it answers with the page, the next page's cursor and `asOf`; 400 for a bad query, 404 for
 * a feed or category that isn't theirs.
 */
export function listItemsController(db: Database): ApiHandler<ItemListResponse> {
    return async (req, res) => {
        const query = parseItemListQuery(req.query);
        const page = await listItems(db, currentUser(res).id, query);

        res.json(page);
    };
}

/**
 * GET /api/items/counts: the reader's item and unread counts.
 *
 * @param db - Database to read and write.
 * @returns The handler; it answers with counts per feed, per category and in total.
 */
export function countItemsController(db: Database): ApiHandler<ItemCountsResponse> {
    return async (_req, res) => {
        const counts = await countItems(db, currentUser(res).id);

        res.json(counts);
    };
}

/**
 * GET /api/items/:id?feed=|category=: one item with its full content, and its neighbours in that list.
 *
 * @param db - Database to read and write.
 * @returns The handler; it answers with the item, `newer` and `older`; 400 for a bad query; 404 `item_not_found` unless the reader follows its feed.
 */
export function getItemController(db: Database): ApiHandler<ItemResponse, { id: string }> {
    return async (req, res) => {
        const id = requireId(req.params.id, 'item_not_found', 'Item not found');
        const response = await getItem(db, currentUser(res).id, id, parseItemScopeQuery(req.query));

        res.json(response);
    };
}

/**
 * PUT /api/items/read { itemIds, isRead }: marks up to 100 items read or unread.
 *
 * @param db - Database to read and write.
 * @returns The handler; it answers with the ids it changed and fresh counts for their feeds.
 */
export function markItemsReadController(db: Database): ApiHandler<MarkItemsReadResponse> {
    return async (req, res) => {
        const request = parseInput(markItemsReadBody, req.body);
        const result = await setItemsRead(db, currentUser(res).id, request);

        res.json(result);
    };
}

/**
 * POST /api/items/mark-all-read { feed? | category?, asOf? }: marks a scope read.
 *
 * @param db - Database to read and write.
 * @returns The handler; it answers with the time it used, the `undo` (null when too large) and fresh counts.
 */
export function markAllReadController(db: Database): ApiHandler<MarkAllReadResponse> {
    return async (req, res) => {
        const command = parseMarkAllRead(req.body);
        const result = await markAllRead(db, currentUser(res).id, command);

        res.json(result);
    };
}

/**
 * POST /api/items/mark-all-read/undo: puts back what a mark-all changed; the client sends the `undo` back
 * unchanged.
 *
 * @param db - Database to read and write.
 * @returns The handler; it answers with fresh counts for the feeds it touched.
 */
export function undoMarkAllReadController(db: Database): ApiHandler<UndoMarkAllReadResponse> {
    return async (req, res) => {
        const undo = parseInput(readUndoBody, req.body);
        const result = await undoMarkAllRead(db, currentUser(res).id, undo);

        res.json(result);
    };
}
