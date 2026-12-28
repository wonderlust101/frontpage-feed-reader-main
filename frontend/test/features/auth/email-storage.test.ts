// Email hand-offs: the pending email (sessionStorage) for the verify page, and the sign-in email (localStorage) that
// lasts as long as the reset link and is cleared once read. Storage that is blocked must never throw into the page.

import { CODE_LIFETIME_MINUTES, RESET_TOKEN_MINUTES } from '@frontpage/shared';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import {
    forgetEmailChange,
    forgetPendingEmail,
    isNewCodeRemembered,
    readEmailChange,
    readLinkedEmail,
    readPendingEmail,
    readSignInEmail,
    rememberEmailChange,
    rememberPendingEmail,
    rememberSignInEmail,
    takeEmailChange,
    takeSignInEmail,
} from '../../../src/features/auth/email-storage';
import { restoreGlobals, setGlobal } from '../../helpers/globals';

const SIGN_IN_KEY = 'frontpage-sign-in-email';

const RESET_TOKEN_MS = RESET_TOKEN_MINUTES * 60 * 1000;

const CODE_LIFETIME_MS = CODE_LIFETIME_MINUTES * 60 * 1000;

const realNow = Date.now;

beforeEach(() => {
    setGlobal('localStorage', memoryStorage());
    setGlobal('sessionStorage', memoryStorage());
});

afterEach(() => {
    Date.now = realNow;
    restoreGlobals();
});

describe('pending email', () => {
    test('is read back until it is forgotten', () => {
        rememberPendingEmail('ada@example.com');
        expect(readPendingEmail()).toBe('ada@example.com');
        forgetPendingEmail();
        expect(readPendingEmail()).toBeNull();
    });

    test('lapses once its code has expired', () => {
        rememberPendingEmail('ada@example.com');
        Date.now = () => realNow() + CODE_LIFETIME_MS - 1000;
        expect(readPendingEmail()).toBe('ada@example.com');
        Date.now = () => realNow() + CODE_LIFETIME_MS + 1;
        expect(readPendingEmail()).toBeNull();
    });

    test('is null, without throwing, when storage is blocked', () => {
        setGlobal('sessionStorage', blockedStorage());
        expect(() => rememberPendingEmail('ada@example.com')).not.toThrow();
        expect(readPendingEmail()).toBeNull();
    });
});

describe('email change', () => {
    test('is read back by the same reader only, until it is forgotten', () => {
        rememberEmailChange('reader-a', 'ada@example.com');
        expect(readEmailChange('reader-a')).toBe('ada@example.com');
        expect(readEmailChange('reader-b')).toBeNull();
        forgetEmailChange();
        expect(readEmailChange('reader-a')).toBeNull();
    });

    test('says whether its code came after an earlier one, also once put back', () => {
        rememberEmailChange('reader-a', 'ada@example.com');
        expect(isNewCodeRemembered()).toBe(false);

        rememberEmailChange('reader-a', 'ada@example.com', true);
        expect(isNewCodeRemembered()).toBe(true);
        takeEmailChange()();
        expect(isNewCodeRemembered()).toBe(true);

        forgetEmailChange();
        expect(isNewCodeRemembered()).toBe(false);
    });

    test('is kept apart from the pending email', () => {
        rememberEmailChange('reader-a', 'ada@example.com');
        expect(readPendingEmail()).toBeNull();
        rememberPendingEmail('grace@example.com');
        forgetPendingEmail();
        expect(readEmailChange('reader-a')).toBe('ada@example.com');
    });

    test('lapses once its code has expired', () => {
        rememberEmailChange('reader-a', 'ada@example.com');
        Date.now = () => realNow() + CODE_LIFETIME_MS - 1000;
        expect(readEmailChange('reader-a')).toBe('ada@example.com');
        Date.now = () => realNow() + CODE_LIFETIME_MS + 1;
        expect(readEmailChange('reader-a')).toBeNull();
    });

    test('taken out, it is gone; put back, it lapses as if it had never left', () => {
        rememberEmailChange('reader-a', 'ada@example.com');

        const putBack = takeEmailChange();

        expect(readEmailChange('reader-a')).toBeNull();
        Date.now = () => realNow() + CODE_LIFETIME_MS - 1000;
        putBack();
        expect(readEmailChange('reader-a')).toBe('ada@example.com');
        Date.now = () => realNow() + CODE_LIFETIME_MS + 1;
        expect(readEmailChange('reader-a')).toBeNull();
    });

    test('put back, it never replaces a newer one, and nothing comes from nothing', () => {
        const putNothingBack = takeEmailChange();

        putNothingBack();
        expect(readEmailChange('reader-a')).toBeNull();

        rememberEmailChange('reader-a', 'ada@example.com');

        const putBack = takeEmailChange();

        rememberEmailChange('reader-a', 'grace@example.com');
        putBack();
        expect(readEmailChange('reader-a')).toBe('grace@example.com');
    });

    test('is null for broken or unexpected saved values', () => {
        for (const saved of ['not json', 'null', '{"email":"ada@example.com","savedAt":1e15}', '{"readerId":"reader-a","email":42,"savedAt":1e15}']) {
            sessionStorage.setItem('frontpage-email-change', saved);
            expect(readEmailChange('reader-a')).toBeNull();
            expect(isNewCodeRemembered()).toBe(false);
        }
    });

    test('is null, without throwing, when storage is blocked', () => {
        setGlobal('sessionStorage', blockedStorage());
        expect(() => rememberEmailChange('reader-a', 'ada@example.com')).not.toThrow();
        expect(() => forgetEmailChange()).not.toThrow();
        expect(() => takeEmailChange()()).not.toThrow();
        expect(isNewCodeRemembered()).toBe(false);
        expect(readEmailChange('reader-a')).toBeNull();
    });
});

describe('linked email', () => {
    afterEach(() => {
        window.history.replaceState(null, '', window.location.pathname);
    });

    test("reads the address an email's link carries in its #fragment", () => {
        window.history.replaceState(null, '', '#email=ada%40example.com');

        expect(readLinkedEmail()).toBe('ada@example.com');
    });

    test('ignores a missing or invalid address', () => {
        expect(readLinkedEmail()).toBeNull();

        window.history.replaceState(null, '', '#email=not-an-address');

        expect(readLinkedEmail()).toBeNull();
    });
});

describe('sign-in email', () => {
    test('is returned once, then cleared', () => {
        rememberSignInEmail('ada@example.com');
        expect(takeSignInEmail()).toBe('ada@example.com');
        expect(takeSignInEmail()).toBeNull();
    });

    test('can be read without clearing it, then taken', () => {
        rememberSignInEmail('ada@example.com');
        expect(readSignInEmail()).toBe('ada@example.com');
        expect(takeSignInEmail()).toBe('ada@example.com');
        expect(readSignInEmail()).toBeNull();
    });

    test('is dropped once the reset link has expired', () => {
        rememberSignInEmail('ada@example.com');
        Date.now = () => realNow() + RESET_TOKEN_MS + 1;
        expect(takeSignInEmail()).toBeNull();

        Date.now = realNow;
        expect(readSignInEmail()).toBeNull();
    });

    test('is null for broken or unexpected saved values', () => {
        for (const saved of ['not json', '"just a string"', '{"email":42,"savedAt":1}', '{"email":"ada@example.com"}', 'null']) {
            localStorage.setItem(SIGN_IN_KEY, saved);
            expect(takeSignInEmail()).toBeNull();
        }
    });

    test('is null, without throwing, when storage is blocked', () => {
        setGlobal('localStorage', blockedStorage());
        expect(() => rememberSignInEmail('ada@example.com')).not.toThrow();
        expect(takeSignInEmail()).toBeNull();
    });
});

// A minimal in-memory Storage, enough for the module under test.
function memoryStorage(): Storage {
    const items = new Map<string, string>();

    return {
        get length() {
            return items.size;
        },
        clear: () => items.clear(),
        getItem: (key) => items.get(key) ?? null,
        key: (index) => [...items.keys()][index] ?? null,
        removeItem: (key) => void items.delete(key),
        setItem: (key, value) => void items.set(key, String(value)),
    };
}

// A Storage that throws on every call, like a blocked one in some private windows.
function blockedStorage(): Storage {
    const blocked = () => {
        throw new Error('blocked');
    };

    return { length: 0, clear: blocked, getItem: blocked, key: blocked, removeItem: blocked, setItem: blocked };
}
