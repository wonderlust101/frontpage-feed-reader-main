import { describe, expect, test } from 'bun:test';
import { isNestedTooDeep, withinLimits } from '../../../src/lib/feed/html-limits';
import { quickestMs } from '../../helpers/timing';

const nested = (depth: number, tag = 'b') => `<${tag}>`.repeat(depth) + 'x' + `</${tag}>`.repeat(depth);

describe('isNestedTooDeep', () => {
    test('a normal article, and one nested deeper than any real one seen (29), are fine', () => {
        expect(isNestedTooDeep('<p>One</p><br><img src="a.jpg"><p>Two</p>')).toBe(false);
        expect(isNestedTooDeep(nested(100, 'div'))).toBe(false);
    });

    test('thousands of siblings, or of tags that never close themselves (<br>, <img>), are not nesting', () => {
        expect(isNestedTooDeep('<p>a</p>'.repeat(5_000))).toBe(false);
        expect(isNestedTooDeep('<br><img src="a.jpg">'.repeat(5_000))).toBe(false);
    });

    test.each(['b', 'blockquote', 'div'])('nested <%s> is too deep, and found fast however much there is', (tag) => {
        const html = `<${tag}>`.repeat(150_000);

        expect(isNestedTooDeep(html)).toBe(true);
        expect(quickestMs(() => isNestedTooDeep(html))).toBeLessThan(100);
    });
});

describe('withinLimits', () => {
    test('gives back what it can read, and null for nothing, too much or too deep', () => {
        expect(withinLimits('<p>Hi</p>')).toBe('<p>Hi</p>');
        expect(withinLimits(undefined)).toBeNull();
        expect(withinLimits('a'.repeat(1_000_001))).toBeNull();
        expect(withinLimits(nested(5_000, 'div'))).toBeNull();
    });

    test('a picture written into the HTML doesn\'t count, as saving drops it', () => {
        const picture = `<img src="data:image/png;base64,${'A'.repeat(1_200_000)}">`;

        expect(withinLimits(`<p>Before</p>${picture}<p>After</p>`)).toBe('<p>Before</p><img src=""><p>After</p>');
    });

    test('bold or font tags that are never closed are left out, and the words stay', () => {
        const lines = Array.from({ length: 300 }, (_, i) => `Line ${i}<br>`);

        expect(withinLimits(lines.map((line) => `<font size="2"><b>${line}`).join(''))).toBe(lines.join(''));
    });
});
