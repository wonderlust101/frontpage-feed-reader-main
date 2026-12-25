// /forgot-password's tab title follows its heading, including the "Wasn't you?" link from the password-changed email.

import { describe, expect, mock, test } from 'bun:test';
import '../../../helpers/navigation';

mock.module('server-only', () => ({}));

const { generateMetadata } = await import('../../../../src/app/(auth)/forgot-password/page');

describe('forgot-password metadata', () => {
    test.each([
        [{}, 'Forgot Your Password?'],
        [{ from: 'changed' }, 'Lock Your Account Back Down'],
    ])('%p is titled %p', async (params, title) => {
        expect(await generateMetadata({ searchParams: Promise.resolve(params) })).toEqual({ title });
    });
});
