// The real API on an in-memory database, as a server of its own: what the site's browser tests of a whole journey talk to
// (frontend/playwright.config.ts starts it). It keeps the codes it would email, and gives them out at /emailed-code.

import express from 'express';
import { startFeedServer } from './feed-server';

// Before anything reads the settings. Nothing here is a secret: the server lives for one test run, on this computer.
Object.assign(process.env, {
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    DATABASE_URL: '',
    DATABASE_URL_UNPOOLED: '',
    AUTH_SECRET: 'browser-tests-only-0123456789abcdef0123456789',
    FEED_ALLOW_LOOPBACK: 'true',
});

const { createApp } = await import('../../src/app');
const { createAuth } = await import('../../src/modules/auth/auth.service');
const { createTestDb } = await import('./test-db');

const codes = new Map<string, string>();
const { db } = await createTestDb();
const feedServer = startFeedServer();
const auth = createAuth(db, async ({ to, text }) => {
    const code = /\b\d{6}\b/.exec(text)?.[0];

    if (code)
        codes.set(to, code);
});
const stories = [1, 2, 3].map((id) => {
    const body = `<p>${`What story ${id} has to say. `.repeat(80)}</p>`;
    // An hour apart, so they are always listed in this order.
    const date = new Date(Date.now() - id * 3_600_000).toUTCString();

    return `<item><guid>${id}</guid><title>Story ${id}</title><link>https://journey.example/${id}</link><description><![CDATA[${body}]]></description><pubDate>${date}</pubDate></item>`;
});

feedServer.serve('/journey.xml', `<rss version="2.0"><channel><title>Journey Weekly</title><link>https://journey.example/</link>${stories.join('')}</channel></rss>`);

const server = express();

server.get('/emailed-code', (req, res) => {
    res.json({ code: codes.get(String(req.query.email)) ?? null, feedUrl: `${feedServer.url}/journey.xml` });
});
server.use(createApp({ db, auth }));
server.listen(Number(process.env.PORT ?? 3221), '127.0.0.1');
