// Reader or guest, by the session cookie alone (the pages check it is valid); staging's prefix decides which one counts.

import { afterEach, describe, expect, mock, test } from 'bun:test';
import { request } from '../../helpers/request-headers';

mock.module('server-only', () => ({}));

const { readVisitor } = await import('../../../src/features/auth/read-visitor');

const savedPrefix = process.env.AUTH_COOKIE_PREFIX;

afterEach(() => {
    request.cookie = '';
    process.env.AUTH_COOKIE_PREFIX = savedPrefix ?? '';
});

describe('readVisitor', () => {
    test('is a guest without a session cookie', async () => {
        request.cookie = 'theme=dark';
        expect(await readVisitor()).toBe('guest');
    });

    test('is a reader with one', async () => {
        process.env.AUTH_COOKIE_PREFIX = '';
        request.cookie = 'better-auth.session_token=abc';
        expect(await readVisitor()).toBe('reader');
    });

    test("with staging's prefix, only the prefixed cookie makes a reader", async () => {
        process.env.AUTH_COOKIE_PREFIX = 'staging';
        request.cookie = 'better-auth.session_token=abc';
        expect(await readVisitor()).toBe('guest');
        request.cookie = 'staging.session_token=abc';
        expect(await readVisitor()).toBe('reader');
    });
});
