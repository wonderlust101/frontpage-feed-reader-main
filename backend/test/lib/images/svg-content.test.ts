import { describe, expect, test } from 'bun:test';
import { gzipSync } from 'node:zlib';
import { hidesPicture } from '../../../src/lib/images/svg-content';

const PICTURE = 'data:image/png;base64,iVBORw0KGgo=';
const svg = (body: string, before = '') => Buffer.from(`${before}<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="64" height="64">${body}</svg>`);

describe('hidesPicture', () => {
    test.each([
        ['a logo', svg('<rect width="64" height="64" fill="#c03030"/>')],
        ['a declared encoding', svg('<path d="M0 0h9"/>', '<?xml version="1.0" encoding="UTF-8"?>\n')],
        ['a byte order mark', Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), svg('<circle r="9"/>')])],
        ['Illustrator\'s namespace entities', svg('<g xmlns:x="&ns_extend;"/>', '<?xml version="1.0" encoding="iso-8859-1"?>\n<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd" [\n\t<!ENTITY ns_extend "http://ns.adobe.com/Extensibility/1.0/">\n]>\n')],
        ['names that only start like one', svg('<imageset/><g id="image"/><title>An image of a feather</title>')],
        ['a prefixed root', Buffer.from('<s:svg xmlns:s="http://www.w3.org/2000/svg" width="9" height="9"><s:rect width="9" height="9"/></s:svg>')],
    ])('no: %s', (_what, source) => {
        expect(hidesPicture(source)).toBe(false);
    });

    test.each([
        ['an image', svg(`<image href="${PICTURE}" width="64" height="64"/>`)],
        ['an image over several lines, with the older address', svg(`<image\n  width="64"\n  xlink:href="${PICTURE}"/>`)],
        ['an image in a filter', svg(`<filter id="f"><feImage href="${PICTURE}"/></filter>`)],
        ['any prefix', svg(`<svg:image xmlns:svg="http://www.w3.org/2000/svg" href="${PICTURE}"/>`)],
        ['a prefix in another script', svg(`<é:image xmlns:é="http://www.w3.org/2000/svg" href="${PICTURE}"/>`)],
        ['another document pulled in', svg('<xi:include xmlns:xi="http://www.w3.org/2001/XInclude" href="data:image/svg+xml;base64,PHN2Zy8+"/>')],
        ['markup in an entity', svg('&pic;', `<!DOCTYPE svg [<!ENTITY pic '<image href="${PICTURE}"/>'>]>`)],
        ['escaped markup in an entity', svg('&pic;', `<!DOCTYPE svg [<!ENTITY pic "&#60;image href='${PICTURE}'/&#62;">]>`)],
        ['an entity built from others', svg('&b;', '<!DOCTYPE svg [<!ENTITY a "x"><!ENTITY b "&a;">]>')],
        ['a parameter entity', svg('', '<!DOCTYPE svg [<!ENTITY % p "x">]>')],
        ['an entity from elsewhere', svg('&far;', '<!DOCTYPE svg [<!ENTITY far SYSTEM "data:text/xml,x">]>')],
        ['a compressed file', gzipSync(svg(`<image href="${PICTURE}"/>`))],
        ['UTF-16', Buffer.from('\ufeff<svg xmlns="http://www.w3.org/2000/svg"/>', 'utf16le')],
        ['an encoding that writes < another way', svg('<rect/>', '<?xml version="1.0" encoding="UTF-7"?>')],
        ['no visible root', Buffer.from([0x4c, 0x6f, 0xa7, 0x94, 0x93])],
    ])('yes: %s', (_what, source) => {
        expect(hidesPicture(source)).toBe(true);
    });

    test('stays fast on 10 MB of anything', () => {
        for (const unit of ['<', '<a', 'a:', '<!ENTITY ', '<!ENTITY a "', ' ', '<g:'] as const) {
            const source = Buffer.from(`<svg>${unit.repeat(10_000_000 / unit.length)}`);
            const started = performance.now();

            hidesPicture(source);
            expect([unit, performance.now() - started < 1_000]).toEqual([unit, true]);
        }
    });
});
