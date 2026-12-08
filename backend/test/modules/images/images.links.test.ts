// Building, checking and rewriting image links: the signature, and article HTML that never names an outside image.

import { describe, expect, test } from 'bun:test';
import { hasValidSignature, iconLink, proxiedLink, proxyArticleImages } from '../../../src/modules/images/images.links';

const SRC = 'https://cdn.example/a.jpg';

function sigOf(link: string | null): string {
    return new URL(link ?? '').searchParams.get('sig') ?? '';
}

describe('iconLink', () => {
    test('is null without a hash', () => expect(iconLink('f1', null)).toBeNull());

    test('builds the absolute path', () => expect(iconLink('f1', 'abc')).toBe('http://localhost:4000/api/images/icons/f1/abc'));
});

describe('proxiedLink', () => {
    test('is null when the encoded address is over 2048 characters', () => {
        const source = `https://cdn.example/${'é'.repeat(400)}.jpg`;

        expect(source.length).toBeLessThan(2048);
        expect(proxiedLink('thumbnail', source)).toBeNull();
    });
});

describe('signatures', () => {
    test('a link verifies', () => {
        const link = new URL(proxiedLink('thumbnail', SRC) ?? '');

        expect(link.origin).toBe('http://localhost:4000');
        expect(link.searchParams.get('url')).toBe(SRC);
        expect(hasValidSignature('thumbnail', SRC, sigOf(link.href))).toBe(true);
    });

    test('one changed character fails', () => {
        const sig = sigOf(proxiedLink('full', SRC));
        const changed = (sig[0] === 'A' ? 'B' : 'A') + sig.slice(1);

        expect(hasValidSignature('full', SRC, changed)).toBe(false);
        expect(hasValidSignature('full', `${SRC}x`, sig)).toBe(false);
    });

    test('a shorter or longer signature fails without throwing', () => {
        const sig = sigOf(proxiedLink('full', SRC));

        expect(hasValidSignature('full', SRC, sig.slice(0, 10))).toBe(false);
        expect(hasValidSignature('full', SRC, `${sig}A`)).toBe(false);
        expect(hasValidSignature('full', SRC, '')).toBe(false);
    });

    test('the kind is part of the signature', () => {
        expect(hasValidSignature('full', SRC, sigOf(proxiedLink('thumbnail', SRC)))).toBe(false);
    });

    test('only http(s) sources get a link', () => {
        expect(proxiedLink('full', null)).toBeNull();
        expect(proxiedLink('full', 'data:image/png;base64,AAAA')).toBeNull();
    });
});

describe('proxyArticleImages', () => {
    test('rewrites every img src', () => {
        const out = proxyArticleImages(`<img src="${SRC}"><img src="https://cdn.example/b.jpg">`);

        expect(out.match(/\/api\/images\/full\?url=/g)).toHaveLength(2);
    });

    test('drops srcset and sizes, and an img without a usable src', () => {
        const out = proxyArticleImages(`<img src="${SRC}" srcset="${SRC} 2x" sizes="100vw"><img srcset="${SRC} 2x"><img src="data:x">`);

        expect(out).not.toContain('srcset');
        expect(out).not.toContain('sizes');
        expect(out.match(/<img/g)).toHaveLength(1);
    });

    test('keeps <source> but drops its srcset inside <picture>', () => {
        const out = proxyArticleImages(`<picture><source srcset="${SRC} 1x" type="image/webp"><img src="${SRC}"></picture>`);

        expect(out).toContain('<source type="image/webp"');
        expect(out).not.toContain('srcset');
    });

    test('rewrites a video poster, and drops an unusable one', () => {
        expect(proxyArticleImages(`<video poster="${SRC}" controls></video>`)).toContain('poster="http://localhost:4000/api/images/full?url=');
        expect(proxyArticleImages('<video poster="data:x" controls></video>')).toBe('<video controls></video>');
    });

    test('leaves no outside image address', () => {
        const out = proxyArticleImages(
            `<img src="${SRC}"><img srcset="${SRC} 2x"><picture><source srcset="${SRC} 1x"></picture><video poster="${SRC}"></video>`,
        );

        expect(out).not.toContain('https://cdn.example');
    });

    test('keeps the rest of the HTML unchanged', () => {
        const html = '<p>Read <a href="https://blog.example/post">this</a></p>';

        expect(proxyArticleImages(html)).toBe(html);
    });
});
