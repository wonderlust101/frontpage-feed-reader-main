// The image routes' input checks: a signed link's query, a thumbnail's width and an icon's params, each failing as a 404
// image_not_found.

import { describe, expect, test } from 'bun:test';
import { proxiedLink } from '../../../src/modules/images/images.links';
import { parseIconParams, parseThumbnailWidth, requireSignedUrl } from '../../../src/modules/images/images.validation';
import { httpErrorThrownBy } from '../../helpers/errors';
import { SAMPLE_UUID } from '../../helpers/factories';

const SOURCE = 'https://images.example/a.png';

// The query a signed link carries, as Express hands it to the controller.
function queryOf(link: string): Record<string, string> {
    return Object.fromEntries(new URL(link).searchParams);
}

function expectNotFound(call: () => unknown) {
    expect(httpErrorThrownBy(call)).toMatchObject({ status: 404, code: 'image_not_found' });
}

describe('parseThumbnailWidth', () => {
    test('no w is the default size, and w=320 the small one', () => {
        expect(parseThumbnailWidth({})).toBeUndefined();
        expect(parseThumbnailWidth({ w: '320' })).toBe(320);
    });

    test('any other w answers image_not_found', () => {
        expectNotFound(() => parseThumbnailWidth({ w: '640' }));
        expectNotFound(() => parseThumbnailWidth({ w: '1' }));
        expectNotFound(() => parseThumbnailWidth({ w: ['320', '320'] }));
    });
});

describe('requireSignedUrl', () => {
    test('returns the url of a signed link', () => {
        expect(requireSignedUrl('thumbnail', queryOf(proxiedLink('thumbnail', SOURCE)!))).toBe(SOURCE);
    });

    test('a missing url, a missing sig, or a repeated url answers image_not_found', () => {
        const { url, sig } = queryOf(proxiedLink('thumbnail', SOURCE)!);

        expectNotFound(() => requireSignedUrl('thumbnail', { sig }));
        expectNotFound(() => requireSignedUrl('thumbnail', { url }));
        expectNotFound(() => requireSignedUrl('thumbnail', { url: [url, url], sig }));
    });

    test('a url over 2048 characters answers image_not_found', () => {
        const long = `https://images.example/${'a'.repeat(2048)}.png`;

        // proxiedLink never signs one, so any signature stands in.
        expectNotFound(() => requireSignedUrl('full', { url: long, sig: 'a'.repeat(22) }));
    });

    test('a signature for another kind or another url answers image_not_found', () => {
        const { url, sig } = queryOf(proxiedLink('thumbnail', SOURCE)!);

        expectNotFound(() => requireSignedUrl('full', { url, sig }));
        expectNotFound(() => requireSignedUrl('thumbnail', { url: `${url}?x`, sig }));
    });
});

describe('parseIconParams', () => {
    test('returns a valid feed id and hash', () => {
        expect(parseIconParams({ feedId: SAMPLE_UUID, hash: '0123456789abcdef' })).toEqual({ feedId: SAMPLE_UUID, hash: '0123456789abcdef' });
    });

    test('a malformed feed id or hash answers image_not_found', () => {
        expectNotFound(() => parseIconParams({ feedId: 'nope', hash: '0123456789abcdef' }));
        expectNotFound(() => parseIconParams({ feedId: SAMPLE_UUID, hash: '0123456789ABCDEF' }));
        expectNotFound(() => parseIconParams({ feedId: SAMPLE_UUID, hash: '0123' }));
    });
});
