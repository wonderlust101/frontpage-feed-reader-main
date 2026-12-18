import { describe, expect, test } from 'bun:test';
import { IMAGE_ALTS_MAX, imageKey, undescribedImageKeys } from '../../../src/lib/feed/image-keys';

describe('imageKey', () => {
    test('one picture at two sizes and on two hosts has one key', () => {
        expect(imageKey('https://a.test/wp-content/uploads/2026/12/Chart-1024x683.png')).toBe('chart');
        expect(imageKey('https://cdn.a.test/chart.png')).toBe('chart');
    });

    test('a relative page address has a key', () => expect(imageKey('/img/hero.jpg')).toBe('hero'));

    test('an address with no file name has none', () => expect(imageKey('https://a.test/')).toBeNull());
});

describe('undescribedImageKeys', () => {
    test('lists images with no alt, not ones with alt or alt=""', () => {
        expect(undescribedImageKeys('<img src="https://a.test/a.jpg"><img src="https://a.test/b.jpg" alt="B"><img src="https://a.test/c.jpg" alt="">')).toEqual(['a']);
    });

    test('one picture shown twice keeps its key', () => {
        expect(undescribedImageKeys('<img src="https://a.test/a.jpg"><p>x</p><img src="https://a.test/a.jpg">')).toEqual(['a']);
    });

    test('leaves out a key two different pictures share', () => {
        expect(undescribedImageKeys('<img src="https://a.test/2025/hero.jpg"><img src="https://a.test/2026/hero.jpg">')).toEqual([]);
    });

    test(`keeps at most ${IMAGE_ALTS_MAX}`, () => {
        const html = Array.from({ length: 150 }, (_, i) => `<img src="https://a.test/p${i}.jpg">`).join('');

        expect(undescribedImageKeys(html)).toHaveLength(IMAGE_ALTS_MAX);
    });
});
