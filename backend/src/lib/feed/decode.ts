import { decodeBuffer, getEncoding, type SnifferOptions } from 'encoding-sniffer';

// The charset parameter of a Content-Type header: `text/xml; charset="ISO-8859-1"` → ISO-8859-1.
const CHARSET_PARAM = /charset\s*=\s*["']?([^;\s"']+)/i;

/**
 * Turns raw feed bytes into text, in whatever encoding the feed uses.
 *
 * @remarks `res.text()` would always assume UTF-8. The encoding is detected the way browsers do it: byte-order mark,
 * then the Content-Type charset, then `<?xml encoding="…"?>`, then UTF-8. The byte-order mark is dropped.
 * @param bytes - The response body as downloaded.
 * @param contentType - The response's Content-Type header, if any.
 * @returns The feed as text.
 */
export function decodeFeed(bytes: Uint8Array, contentType?: string | null): string {
    // XML allows no NUL characters, and Postgres refuses to store one.
    return decodeBuffer(asBuffer(bytes), snifferOptions(contentType)).replaceAll('\0', '');
}

/**
 * The encoding {@link decodeFeed} would use for these bytes; for tests and debugging.
 *
 * @param bytes - The response body as downloaded.
 * @param contentType - The response's Content-Type header, if any.
 * @returns The encoding's name, e.g. "UTF-8" or "windows-1252".
 */
export function detectCharset(bytes: Uint8Array, contentType?: string | null): string {
    return getEncoding(bytes, snifferOptions(contentType));
}

/**
 * Wraps the bytes as a Node Buffer, which encoding-sniffer expects, without copying them.
 *
 * @param bytes - The bytes to wrap.
 * @returns A Buffer over the same memory.
 */
function asBuffer(bytes: Uint8Array) {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

/**
 * encoding-sniffer's options: trust the Content-Type charset when there is one, otherwise let it check the bytes.
 *
 * @param contentType - The response's Content-Type header, if any.
 * @returns The options, defaulting to UTF-8.
 */
function snifferOptions(contentType: string | null | undefined): SnifferOptions {
    const charset = contentType?.match(CHARSET_PARAM)?.[1];

    return { transportLayerEncodingLabel: charset, defaultEncoding: 'UTF-8' };
}
