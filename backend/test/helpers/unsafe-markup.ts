import { DomUtils, parseDocument } from 'htmlparser2';

const EXECUTABLE_ELEMENTS = new Set(['script', 'style', 'object', 'embed']);
const URL_ATTRIBUTES = new Set(['href', 'src', 'action', 'formaction', 'data', 'srcset', 'xlink:href', 'poster', 'background', 'cite', 'ping']);

/**
 * Finds what in this HTML could run: executable elements, on* attributes, and javascript:/vbscript:/data:text/html URLs.
 *
 * @remarks Parses the HTML, so escaped code text and prose are text nodes and pass.
 * @param html - The HTML to check.
 * @returns One entry per unsafe element or attribute; empty when the HTML is clean.
 */
export function unsafeMarkup(html: string): string[] {
    return DomUtils.findAll(() => true, parseDocument(html).children).flatMap((node) => {
        if (!('attribs' in node))
            return [];

        const found = EXECUTABLE_ELEMENTS.has(node.name) ? [`<${node.name}>`] : [];

        for (const [name, value] of Object.entries(node.attribs)) {
            // Browsers drop whitespace and control characters inside a scheme ("java\tscript:").
            const url = value.replace(/[\u0000- ]/g, '').toLowerCase();

            if (name.startsWith('on') || (URL_ATTRIBUTES.has(name) && /^(?:javascript|vbscript|data:text\/html)/.test(url)))
                found.push(`${node.name} ${name}`);
        }

        return found;
    });
}
