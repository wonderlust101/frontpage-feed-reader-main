// The 8-character id in article addresses (/feed/the-verge/x7Kp2mQa): base58, so no 0/O or I/l to misread.

const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const LENGTH = 8;
// 232 = 4 × 58: bytes from 232 up are skipped, or the first 24 characters would come up more often.
const UNBIASED_LIMIT = 232;

export const SHORT_ID_PATTERN = /^[1-9A-HJ-NP-Za-km-z]{8}$/;

/**
 * A random short id: 58^8 ≈ 128 trillion of them, so a clash is rare and the unique index catches the one that happens.
 *
 * @returns 8 base58 characters.
 */
export function createShortId(): string {
    let id = '';

    while (id.length < LENGTH) {
        for (const byte of crypto.getRandomValues(new Uint8Array(LENGTH))) {
            if (byte < UNBIASED_LIMIT && id.length < LENGTH)
                id += ALPHABET[byte % ALPHABET.length];
        }
    }

    return id;
}
