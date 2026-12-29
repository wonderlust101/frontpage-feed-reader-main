// Live SSRF check: public DNS names that point at 127.0.0.1 (what an attacker would use to dodge a hostname
// check) must be refused by the server's downloader. Needs real DNS, so it's opt-in: bun run test:live

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { fetchUpstream } from '../../src/modules/feeds/feeds.fetch';
import { httpErrorFrom } from '../helpers/errors';
import { startFeedServer } from '../helpers/feed-server';

describe.skipIf(!process.env.LIVE_FEEDS)('live SSRF protection', () => {
    let local: ReturnType<typeof startFeedServer>;

    beforeAll(() => {
        local = startFeedServer();
    });

    afterAll(async () => {
        await local?.stop();
    });

    test.each(['localtest.me', '127.0.0.1.nip.io'])('refuses %s', async (host) => {
        const url = new URL(`http://${host}:${new URL(local.url).port}/feed.xml`);

        expect(await httpErrorFrom(fetchUpstream(url, {}))).toMatchObject({ status: 400, code: 'blocked_url' });
        expect(local.hits['/feed.xml']).toBeUndefined();
    });
});
