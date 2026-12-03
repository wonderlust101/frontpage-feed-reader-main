// HTTP in/out for /api/items: validate the request, call the service as the signed-in reader, send the answer.
// No error handling here: thrown errors become JSON in middleware/error-handler.ts. requireAuth runs first (see the routes).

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
import { parseItemListQuery, parseMarkAllRead } from './items.validation';

// GET /api/items?feed=|category=&unread=&order=&limit=&cursor=: one page of the reader's items and the next page's cursor.
export function listItemsController(db: Database): ApiHandler<ItemListResponse> {
    return async (req, res) => {
        const query = parseItemListQuery(req.query);
        const page = await listItems(db, currentUser(res).id, query);

        res.json(page);
    };
}

// GET /api/items/counts: item and unread counts per feed, per category and in total.
export function countItemsController(db: Database): ApiHandler<ItemCountsResponse> {
    return async (_req, res) => {
        const counts = await countItems(db, currentUser(res).id);

        res.json(counts);
    };
}

// GET /api/items/:id: one item with its full content, for the reader view.
export function getItemController(db: Database): ApiHandler<ItemResponse, { id: string }> {
    return async (req, res) => {
        const item = await getItem(db, currentUser(res).id, requireId(req.params.id, 'not_found', 'Item not found'));

        res.json({ item });
    };
}

// PUT /api/items/read { itemIds, isRead }: marks up to 100 items read or unread, then sends fresh counts.
export function markItemsReadController(db: Database): ApiHandler<MarkItemsReadResponse> {
    return async (req, res) => {
        const request = parseInput(markItemsReadBody, req.body);
        const result = await setItemsRead(db, currentUser(res).id, request);

        res.json(result);
    };
}

// POST /api/items/mark-all-read { feed? | category?, asOf? }: marks a scope read and sends what it changed, for undo.
export function markAllReadController(db: Database): ApiHandler<MarkAllReadResponse> {
    return async (req, res) => {
        const command = parseMarkAllRead(req.body);
        const result = await markAllRead(db, currentUser(res).id, command);

        res.json(result);
    };
}

// POST /api/items/mark-all-read/undo: the `undo` from mark-all, sent back unchanged.
export function undoMarkAllReadController(db: Database): ApiHandler<UndoMarkAllReadResponse> {
    return async (req, res) => {
        const undo = parseInput(readUndoBody, req.body);
        const result = await undoMarkAllRead(db, currentUser(res).id, undo);

        res.json(result);
    };
}
