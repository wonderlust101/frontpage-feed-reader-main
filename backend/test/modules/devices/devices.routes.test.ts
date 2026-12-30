// /api/devices over HTTP: the reader's own signed-in browsers, and signing them out. Sessions are made by really signing
// in, so "signed out" means that browser's next request answers 401.

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import type { DeviceListResponse } from '@frontpage/shared';
import { sessions } from '../../../src/modules/auth/auth.schema';
import { signIn, signUp, startTestApp, type ApiClient, type TestApp } from '../../helpers/test-app';

const FIREFOX = 'Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const HOUR_MS = 3_600_000;

let server: TestApp;

beforeAll(async () => {
    server = await startTestApp();
});

afterAll(async () => {
    await server.close();
});

// One reader in three browsers: the one they signed up in, a computer and a phone.
async function readerWithThreeDevices() {
    const email = `${crypto.randomUUID()}@example.com`;

    await signUp(server.url, email);

    return { computer: await signIn(server.url, email, FIREFOX), phone: await signIn(server.url, email, IPHONE) };
}

async function devicesOf(client: ApiClient) {
    const res = await client.get(devicesPath(client));

    expect(res.status).toBe(200);

    return ((await res.json()) as DeviceListResponse).devices;
}

// Every request says whose devices the page shows.
const devicesPath = ({ userId }: ApiClient, id = '') => `/api/devices${id && `/${id}`}?reader=${userId}`;

const statusOf = async (client: ApiClient) => (await client.get('/api/preferences')).status;

describe('/api/devices signed out', () => {
    test.each([
        ['GET', '/api/devices'],
        ['DELETE', '/api/devices'],
        ['DELETE', '/api/devices/M7tD12z7l9n0if47OC0zfWbGw0avgxZL'],
    ])('%s %s → 401 unauthorized', async (method, path) => {
        const res = await fetch(`${server.url}${path}`, { method });

        expect(res.status).toBe(401);
        expect(await res.json()).toEqual({ error: { code: 'unauthorized', message: 'Sign in to continue', retryable: false } });
    });
});

describe('GET /api/devices', () => {
    test('this device first, then the newest; never a token or the raw user agent, and never cached', async () => {
        const { computer } = await readerWithThreeDevices();
        const res = await computer.get(devicesPath(computer));
        const { devices } = (await res.json()) as DeviceListResponse;

        expect(res.headers.get('Cache-Control')).toBe('no-store');
        expect(devices.map(({ name, kind, isCurrent }) => ({ name, kind, isCurrent }))).toEqual([
            { name: 'Firefox on Linux', kind: 'computer', isCurrent: true },
            { name: 'Safari on iOS', kind: 'phone', isCurrent: false },
            { name: null, kind: 'unknown', isCurrent: false },
        ]);
        expect(Object.keys(devices[0]!).sort()).toEqual(['id', 'ipAddress', 'isCurrent', 'kind', 'lastActiveAt', 'name', 'signedInAt']);
        expect(devices[0]!.ipAddress).toBe('127.0.0.1');
        expect(new Date(devices[0]!.lastActiveAt).toISOString()).toBe(devices[0]!.lastActiveAt);
        expect(new Date(devices[0]!.signedInAt).toISOString()).toBe(devices[0]!.signedInAt);
    });

    // Better Auth saves an IPv6 address's network part (its first half), every zero written out.
    test.each([
        ['2001:0db8:85a3:08d3:0000:0000:0000:0000', '2001:db8:85a3:8d3::'],
        ['203.0.113.7', '203.0.113.7'],
        ['not:an:address', 'not:an:address'],
        // Better Auth saves this when the proxy sent none.
        ['', null],
        [null, null],
    ])('the address %p is shown as %p', async (saved, shown) => {
        const reader = await signUp(server.url);

        await server.db.update(sessions).set({ ipAddress: saved }).where(eq(sessions.userId, reader.userId));

        expect((await devicesOf(reader))[0]!.ipAddress).toBe(shown);
    });

    // Anyone can sign in to their own account thousands of times, so the list is cut and so is each label, in the query:
    // both would otherwise be loaded whole.
    test('at most 100, this one still first, and only the start of a very long user agent', async () => {
        const reader = await signUp(server.url);
        const expiresAt = new Date(Date.now() + HOUR_MS);

        await server.db.insert(sessions).values(
            Array.from({ length: 150 }, (_, index) => ({ id: `many-${index}`, token: `many-${reader.userId}-${index}`, userId: reader.userId, expiresAt, updatedAt: expiresAt, userAgent: `${'x'.repeat(600)} ${FIREFOX}` })),
        );

        const devices = await devicesOf(reader);

        expect(devices).toHaveLength(100);
        expect(devices[0]!.isCurrent).toBe(true);
        expect(devices[1]!.name).toBeNull();
        expect((await reader.send('DELETE', devicesPath(reader))).status).toBe(204);
        expect(await devicesOf(reader)).toHaveLength(1);
    });

    // Better Auth's own list refuses a session older than a day (its freshAge).
    test('a session 25 hours old still gets its list', async () => {
        const reader = await signUp(server.url);

        await server.db.update(sessions).set({ createdAt: new Date(Date.now() - 25 * HOUR_MS) }).where(eq(sessions.userId, reader.userId));

        expect(await devicesOf(reader)).toHaveLength(1);
    });

    test('expired sessions and other readers are left out', async () => {
        const { computer, phone } = await readerWithThreeDevices();
        const [phoneRow] = await devicesOf(phone);

        await signUp(server.url);
        await server.db.update(sessions).set({ expiresAt: new Date(Date.now() - HOUR_MS) }).where(eq(sessions.id, phoneRow!.id));

        expect((await devicesOf(computer)).map((device) => device.name)).toEqual(['Firefox on Linux', null]);
    });
});

// Another account signed in since, in another tab: this page still shows the first one's devices.
describe('a page left open by another reader', () => {
    test.each(['list', 'sign out one', 'sign out the others'])('%s → 401, and nobody is signed out', async (action) => {
        const { computer, phone } = await readerWithThreeDevices();
        const stranger = await signUp(server.url);
        const [phoneRow] = await devicesOf(phone);
        const stale = action === 'sign out one' ? devicesPath(stranger, phoneRow!.id) : devicesPath(stranger);

        for (const path of [stale, stale.split('?')[0]!, `${stale}&reader=${computer.userId}`]) {
            const res = action === 'list' ? await computer.get(path) : await computer.send('DELETE', path);

            expect(res.status).toBe(401);
            expect(((await res.json()) as { error: { code: string } }).error.code).toBe('unauthorized');
        }

        expect(await Promise.all([computer, phone, stranger].map(statusOf))).toEqual([200, 200, 200]);
    });
});

describe('DELETE /api/devices/:id', () => {
    test('signs that device out and keeps the others', async () => {
        const { computer, phone } = await readerWithThreeDevices();
        const phoneRow = (await devicesOf(computer)).find((device) => device.kind === 'phone')!;
        const res = await computer.send('DELETE', devicesPath(computer, phoneRow.id));

        expect([res.status, await res.text()]).toEqual([204, '']);
        expect([await statusOf(phone), await statusOf(computer)]).toEqual([401, 200]);
        expect(await devicesOf(computer)).toHaveLength(2);
    });

    test('another reader’s, this one, one already signed out and a made-up id → the same 404, and nobody is signed out', async () => {
        const { computer, phone } = await readerWithThreeDevices();
        const stranger = await signUp(server.url);
        const [strangerRow] = await devicesOf(stranger);
        const [ownRow] = await devicesOf(computer);

        for (const id of [strangerRow!.id, ownRow!.id, 'nope', '%00', '%25', 'x'.repeat(5000)]) {
            const res = await computer.send('DELETE', devicesPath(computer, id));

            expect(res.status).toBe(404);
            expect(await res.json()).toEqual({ error: { code: 'device_not_found', message: 'Device not found', retryable: false } });
        }

        expect(await Promise.all([computer, phone, stranger].map(statusOf))).toEqual([200, 200, 200]);
    });

    test('pressed twice at once: one 204, one 404', async () => {
        const { computer } = await readerWithThreeDevices();
        const { id } = (await devicesOf(computer))[1]!;
        const statuses = await Promise.all([1, 2].map(async () => (await computer.send('DELETE', devicesPath(computer, id))).status));

        expect(statuses.sort()).toEqual([204, 404]);
    });
});

describe('DELETE /api/devices', () => {
    test('signs out every device but this one, and nobody else', async () => {
        const { computer, phone } = await readerWithThreeDevices();
        const stranger = await signUp(server.url);

        expect((await computer.send('DELETE', devicesPath(computer))).status).toBe(204);
        expect(await Promise.all([computer, phone, stranger].map(statusOf))).toEqual([200, 401, 200]);
        expect(await devicesOf(computer)).toHaveLength(1);
    });

    test('with no other device → 204 all the same', async () => {
        const reader = await signUp(server.url);

        expect((await reader.send('DELETE', devicesPath(reader))).status).toBe(204);
        expect(await statusOf(reader)).toBe(200);
    });
});
