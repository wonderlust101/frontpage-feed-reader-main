// inTurn with handlers that wait to be let go: one reader's writes go two at a time and the rest wait, nobody else does, and
// a write whose reader left keeps its turn until its work is done.

import { afterAll, beforeAll, beforeEach, expect, test } from 'bun:test';
import express from 'express';
import { inTurn } from '../../src/middleware/in-turn';
import type { NoParams } from '../../src/types/api-request';
import { startTestServer } from '../helpers/test-server';

let server: Awaited<ReturnType<typeof startTestServer>>;
// The writes under way, by reader, each with what lets it end.
let underWay: { reader: string; end: () => void }[];

beforeAll(async () => {
    const app = express();

    app.post('/write', (req, res, next) => {
        res.locals.auth = { user: { id: req.get('X-Reader') } } as never;
        next();
    }, inTurn<void, NoParams>(async (req, res) => {
        await new Promise<void>((end) => {
            underWay.push({ reader: req.get('X-Reader')!, end });
        });
        res.status(204).end();
    }));
    server = await startTestServer(app);
});

afterAll(async () => {
    await server.close();
});

beforeEach(() => {
    underWay = [];
});

const write = (reader: string, signal?: AbortSignal) => fetch(`${server.url}/write`, { method: 'POST', headers: { 'X-Reader': reader }, signal });

// Once `count` of them are under way, and any other had time to be.
async function readersUnderWay(count: number): Promise<string[]> {
    for (let waited = 0; underWay.length < count && waited < 2_000; waited += 10)
        await Bun.sleep(10);

    await Bun.sleep(50);

    return underWay.map(({ reader }) => reader);
}

test('one reader’s writes go two at a time, and somebody else’s don’t wait for them', async () => {
    const writes = [write('ada'), write('ada'), write('ada')];

    expect(await readersUnderWay(2)).toEqual(['ada', 'ada']);

    writes.push(write('ben'));
    expect(await readersUnderWay(3)).toEqual(['ada', 'ada', 'ben']);

    underWay[0]!.end();
    expect(await readersUnderWay(4)).toEqual(['ada', 'ada', 'ben', 'ada']);

    for (const { end } of underWay)
        end();

    expect((await Promise.all(writes)).map((res) => res.status)).toEqual([204, 204, 204, 204]);
});

test('a reader who leaves doesn’t free the turn while the work goes on', async () => {
    const left = new AbortController();
    const abandoned = [write('cleo', left.signal), write('cleo', left.signal)].map((request) => request.catch(() => null));

    expect(await readersUnderWay(2)).toEqual(['cleo', 'cleo']);
    left.abort();
    await Promise.all(abandoned);

    const next = write('cleo');

    expect(await readersUnderWay(2)).toEqual(['cleo', 'cleo']);

    underWay[0]!.end();
    expect(await readersUnderWay(3)).toEqual(['cleo', 'cleo', 'cleo']);

    for (const { end } of underWay)
        end();

    expect((await next).status).toBe(204);
});
