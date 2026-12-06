import { describe, expect, test } from 'bun:test';
import { isWebUrl } from '../../src/lib/web-url';

describe('isWebUrl', () => {
    test.each(['https://a.example', 'HTTP://a.example'])('%s is a web address', (url) => {
        expect(isWebUrl(url)).toBe(true);
    });

    test.each(['javascript:alert(1)', 'data:text/html,x', '//evil.example', '', null, undefined])('%p is not', (url) => {
        expect(isWebUrl(url)).toBe(false);
    });
});
