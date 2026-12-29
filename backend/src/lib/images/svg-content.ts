const GZIP_SIGNATURE = [0x1f, 0x8b];

// Encodings that write a tag's characters as ASCII does, so a tag can be seen without decoding.
const PLAIN_ENCODING = /^(?:utf-?8|(?:us-)?ascii|iso-8859-\d{1,2}|windows-125\d)$/i;

const DECLARED_ENCODING = /^\uFEFF?\s*<\?xml[^>]{0,200}?\sencoding\s*=\s*["']([^"']{0,40})/i;

const ROOT = /<(?:[^\s<>/:]{1,40}:)?svg[\s/>]/i;

// XInclude pulls in another document, which a data: address can hold whole.
const PICTURE_TAG = /<(?:[^\s<>/:]{1,40}:)?(?:image|feimage|include)[\s/>]/i;

// An entity stands for text of its own. Illustrator writes namespace addresses in them; markup, a reference to more, or
// one read from elsewhere could be a picture.
const PLAIN_ENTITY = /^<!ENTITY\s+[^\s%"'<>&]{1,100}\s+(?:"[^"<&%]{0,2000}"|'[^'<&%]{0,2000}')\s*>/;

/**
 * Whether an SVG has a picture inside, or could hide one. librsvg decodes such a picture whole, whatever size the SVG
 * itself declares, so the pixel cap never sees it: 645 KB took 1.5 GB of memory.
 *
 * @remarks Goes by the text, so it answers true for what it can't read: a compressed file, UTF-16, an encoding that
 * writes `<` another way.
 * @param source - The file's bytes, already known to be an SVG.
 * @returns False only when every tag can be seen and none of them is a picture.
 */
export function hidesPicture(source: Uint8Array): boolean {
    if (GZIP_SIGNATURE.every((byte, i) => source[i] === byte))
        return true;

    const text = new TextDecoder().decode(source);
    const encoding = DECLARED_ENCODING.exec(text)?.[1];

    if (text.includes('\0') || (encoding !== undefined && !PLAIN_ENCODING.test(encoding)) || !ROOT.test(text))
        return true;

    return PICTURE_TAG.test(text) || hasUnclearEntity(text);
}

/**
 * Whether the SVG declares an entity that isn't plain text.
 *
 * @param text - The SVG.
 * @returns True for one that holds markup or another entity, or is read from elsewhere.
 */
function hasUnclearEntity(text: string): boolean {
    for (let at = text.indexOf('<!ENTITY'); at !== -1; at = text.indexOf('<!ENTITY', at + 1)) {
        if (!PLAIN_ENTITY.test(text.slice(at, at + 2_200)))
            return true;
    }

    return false;
}
