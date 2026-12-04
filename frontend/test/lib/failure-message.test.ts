// failureMessage: the lines every request failure shares, and a feature's own line for each code it knows.

import { describe, expect, test } from 'bun:test';
import { failureMessage } from '../../src/lib/failure-message';

const KNOWN = { pin_limit_reached: 'Pinned is full.' };

describe('failureMessage', () => {
    test('a request with no answer blames the connection only when the browser is offline', () => {
        expect(failureMessage({ status: 0, offline: true }, KNOWN)).toBe("You're offline. Reconnect, then try again.");
        expect(failureMessage({ status: 0 }, KNOWN)).toBe("Frontpage isn't answering right now. Try again in a few minutes.");
    });

    test("a code the feature knows gets the feature's line", () => {
        expect(failureMessage({ status: 409, code: 'pin_limit_reached' }, KNOWN)).toBe('Pinned is full.');
    });

    test('anything else gets the fallback', () => {
        expect(failureMessage({ status: 409, code: 'something_new' }, KNOWN)).toBe("That's a hiccup on our side. Try again in a moment.");
        expect(failureMessage({ status: 500 }, KNOWN)).toBe("That's a hiccup on our side. Try again in a moment.");
    });
});
