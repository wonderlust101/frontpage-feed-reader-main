// /reset-password's tab title follows its heading: an expired or missing link says so in the first HTML. The page never
// sends a Referer and stays out of search results either way.

import { describe, expect, mock, test } from 'bun:test';
import '../../../helpers/navigation';

mock.module('server-only', () => ({}));

const { generateMetadata } = await import('../../../../src/app/(auth)/reset-password/page');

describe('reset-password metadata', () => {
    test.each([
        [{ token: 'abc' }, 'Choose a New Password'],
        [{}, 'This Link No Longer Works'],
        [{ token: 'abc', error: 'INVALID_TOKEN' }, 'This Link No Longer Works'],
    ])('%p is titled %p', async (params, title) => {
        expect(await generateMetadata({ searchParams: Promise.resolve(params) })).toEqual({ title, referrer: 'no-referrer', robots: { index: false } });
    });
});
