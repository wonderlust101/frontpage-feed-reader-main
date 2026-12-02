// HTTP in/out for /api/items: validate the request, call the service as the signed-in reader, send the answer.
// No error handling here: thrown errors become JSON in middleware/error-handler.ts. requireAuth runs first (see the routes).

import type { Response } from 'express';
import type {
    ItemCountsResponse,
    ItemListResponse,
    ItemResponse,
    MarkAllReadResponse,
    MarkItemsReadResponse,
    UndoMarkAllReadResponse,
} from '@frontpage/shared';
import { markItemsReadBody, readUndoBody } from '@frontpage/shared/requests';
import { requireDatabase } from '../../db';
import { parseInput, requireId } from '../../lib/validation';
import { currentUser } from '../../middleware/require-auth';
import type { ApiRequest } from '../../types/api-request';
import { markAllRead, setItemsRead, undoMarkAllRead } from './items.read-state';
import { countItems, getItem, listItems } from './items.service';
import { parseItemListQuery, parseMarkAllRead } from './items.validation';

// GET /api/items?feed=|category=&unread=&order=&limit=&cursor=: one page of the reader's items and the next page's cursor.
export async function listItemsController(req: ApiRequest, res: Response<ItemListResponse>) {
    const query = parseItemListQuery(req.query);
    const page = await listItems(requireDatabase(), currentUser(res).id, query);

    res.json(page);
}

// GET /api/items/counts: item and unread counts per feed, per category and in total.
export async function countItemsController(_req: ApiRequest, res: Response<ItemCountsResponse>) {
    const counts = await countItems(requireDatabase(), currentUser(res).id);

    res.json(counts);
}

// GET /api/items/:id: one item with its full content, for the reader view.
export async function getItemController(req: ApiRequest<{ id: string }>, res: Response<ItemResponse>) {
    const item = await getItem(requireDatabase(), currentUser(res).id, requireId(req.params.id, 'not_found', 'Item not found'));

    res.json({ item });
}

// PUT /api/items/read { itemIds, isRead }: marks up to 100 items read or unread, then sends fresh counts.
export async function markItemsReadController(req: ApiRequest, res: Response<MarkItemsReadResponse>) {
    const request = parseInput(markItemsReadBody, req.body);
    const result = await setItemsRead(requireDatabase(), currentUser(res).id, request);

    res.json(result);
}

// POST /api/items/mark-all-read { feed? | category?, asOf? }: marks a scope read and sends what it changed, for undo.
export async function markAllReadController(req: ApiRequest, res: Response<MarkAllReadResponse>) {
    const command = parseMarkAllRead(req.body);
    const result = await markAllRead(requireDatabase(), currentUser(res).id, command);

    res.json(result);
}

// POST /api/items/mark-all-read/undo: the `undo` from mark-all, sent back unchanged.
export async function undoMarkAllReadController(req: ApiRequest, res: Response<UndoMarkAllReadResponse>) {
    const undo = parseInput(readUndoBody, req.body);
    const result = await undoMarkAllRead(requireDatabase(), currentUser(res).id, undo);

    res.json(result);
}
