// /sign-in's tab title follows its heading: "Password changed" after a reset, so it is right in the first HTML.

import { describe, expect, mock, test } from 'bun:test';
import '../../../helpers/navigation';

mock.module('server-only', () => ({}));

const { generateMetadata } = await import('../../../../src/app/(auth)/sign-in/page');

describe('sign-in metadata', () => {
    test.each([
        [{}, 'Sign in'],
        [{ reset: '1' }, 'Password changed'],
    ])('%p is titled %p', async (params, title) => {
        expect(await generateMetadata({ searchParams: Promise.resolve(params) })).toEqual({ title });
    });
});
