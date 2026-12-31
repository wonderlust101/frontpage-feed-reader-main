const GZIP_SIGNATURE = [0x1f, 0x8b];

// Encodings that write a tag's characters as ASCII does, so a tag can be seen without decoding.
const PLAIN_ENCODING = /^(?:utf-?8|(?:us-)?ascii|iso-8859-\d{1,2}|windows-125\d)$/i;

const DECLARED_ENCODING = /^\uFEFF?\s*<\?xml[^>]{0,200}?\sencoding\s*=\s*["']([^"']{0,40})/i;

const ROOT = /<(?:[^\s<>/:]{1,40}:)?svg[\s/>]/i;

// XInclude pulls in another document, which a data: address can hold whole.
const PICTURE_TAG = /<(?:[^\s<>/:]+:)?(?:image|feimage|include)[\s/>]/i;

// An address that isn't a part of this file (#id) can be a data: one that holds another SVG, picture and all. A web
// address is only ever a link: librsvg loads none.
const OUTSIDE_REFERENCE = /\bhref\s*=\s*["'](?!\s*(?:#|https?:\/\/|["']))|\burl\((?!\s*(?:["']|&quot;|&apos;|&#3[49];)?\s*#)|@import/i;

// A letter, "(", ":" or "\\" written as a number, or anything after a backslash in CSS, can spell one of those unseen.
const DISGUISED_LETTER = /&#(?:0*(?:40|58|6[5-9]|[78]\d|9[0278]|99|1[01]\d|12[0-2])|x0*(?:28|3a|5c|[46][1-9a-f]|[57][0-9a]));|\\[0-9a-z\r\n]/i;

// An entity stands for text of its own. Illustrator writes namespace addresses in them; markup, a reference to more, or
// one read from elsewhere could be a picture.
const PLAIN_ENTITY = /^<!ENTITY\s+[^\s%"'<>&]{1,100}\s+(?:"[^"<&%]{0,2000}"|'[^'<&%]{0,2000}')\s*>/;

// How a file of each photo format starts: PNG, JPEG, GIF, WebP, TIFF (either byte order), ICO.
const PHOTO_SIGNATURES = [
    [0x89, 0x50, 0x4e, 0x47],
    [0xff, 0xd8, 0xff],
    [0x47, 0x49, 0x46, 0x38],
    [0x52, 0x49, 0x46, 0x46],
    [0x49, 0x49, 0x2a, 0x00],
    [0x4d, 0x4d, 0x00, 0x2a],
    [0x00, 0x00, 0x01, 0x00],
];

/**
 * Whether a file is a photo by how it starts, so surely not an SVG: that is text, and can hide what it is behind any
 * amount of comment. Only a photo is safe to open in the server's own process.
 *
 * @param source - The file's bytes.
 * @returns False for a drawing, and for anything else we don't know.
 */
export function isPhoto(source: Uint8Array): boolean {
    // An AVIF starts with the length of its first box, under 16 MB, and the box's name.
    const isAvif = source[0] === 0 && [0x66, 0x74, 0x79, 0x70].every((byte, i) => source[4 + i] === byte);

    return isAvif || PHOTO_SIGNATURES.some((signature) => signature.every((byte, i) => source[i] === byte));
}

/**
 * Whether a file is compressed with gzip, as a .svgz is.
 *
 * @param source - The file's bytes.
 * @returns True when it starts like one.
 */
function isGzip(source: Uint8Array): boolean {
    return GZIP_SIGNATURE.every((byte, i) => source[i] === byte);
}

/**
 * Whether an SVG has a picture inside, or could hide one. librsvg decodes such a picture whole, whatever size the SVG
 * itself declares, so the pixel cap never sees it: 645 KB took 1.5 GB of memory.
 *
 * @remarks Goes by the text, so it answers true for what it can't read: a compressed file, UTF-16, an encoding that
 * writes `<` another way, letters written as numbers.
 * @param source - The file's bytes, already known to be an SVG.
 * @returns False only when every tag and address can be seen, and none is a picture or could bring one in.
 */
export function hidesPicture(source: Uint8Array): boolean {
    if (isGzip(source))
        return true;

    const text = new TextDecoder().decode(source);
    const encoding = DECLARED_ENCODING.exec(text)?.[1];

    if (text.includes('\0') || (encoding !== undefined && !PLAIN_ENCODING.test(encoding)) || !ROOT.test(text))
        return true;

    return PICTURE_TAG.test(text) || OUTSIDE_REFERENCE.test(text) || DISGUISED_LETTER.test(text) || hasUnclearEntity(text);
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
