// The reader this tab shows: named on every request that carries the session, and remembered across the load that leaves.

import { withDom } from '../helpers/dom';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { apiRequest } from '../../src/lib/api/browser';
import { endSession } from '../../src/lib/full-page-load';
import { showReader, takeLeftReader } from '../../src/lib/shown-reader';
import { stubApi, type ApiStub } from '../helpers/api';
import { restoreGlobals, setGlobal } from '../helpers/globals';
import { trackNavigations } from '../helpers/navigation';

withDom();

let api: ApiStub;

beforeEach(() => {
    trackNavigations();
    sessionStorage.clear();
    api = stubApi();
    api.answer('GET', /^\/api\//, {}, {}, {});
});

afterEach(() => {
    api.restore();
    showReader(null);
});

describe('requests', () => {
    test('name the reader the page shows, after what the path already asks', async () => {
        showReader('ada');
        await apiRequest('GET', '/api/categories');
        await apiRequest('GET', '/api/items?limit=30');

        expect(api.queries).toEqual(['reader=ada', 'limit=30&reader=ada']);
    });

    test('name a reader once: a path that has one keeps it', async () => {
        showReader('ada');
        await apiRequest('GET', '/api/devices?reader=ada');

        expect(api.queries).toEqual(['reader=ada']);
    });

    test('name nobody without the session (a guest\'s reads), or while nobody is shown', async () => {
        await apiRequest('GET', '/api/categories');
        showReader('ada');
        await apiRequest('GET', '/api/guest/feeds', undefined, undefined, { credentials: 'omit' });

        expect(api.queries).toEqual(['', '']);
    });
});

describe('the reader whose page was left', () => {
    test('is there once, after the load', () => {
        showReader('ada');
        endSession();

        expect([takeLeftReader(), takeLeftReader()]).toEqual(['ada', null]);
    });

    test('is nobody when the page was nobody\'s, or storage is blocked', () => {
        endSession();
        expect(takeLeftReader()).toBeNull();

        const refuse = () => {
            throw new Error('blocked');
        };

        setGlobal('sessionStorage', { getItem: refuse, setItem: refuse, removeItem: refuse });

        try {
            showReader('ada');
            endSession();
            expect(takeLeftReader()).toBeNull();
        } finally {
            restoreGlobals();
        }

        expect(takeLeftReader()).toBeNull();
    });
});
