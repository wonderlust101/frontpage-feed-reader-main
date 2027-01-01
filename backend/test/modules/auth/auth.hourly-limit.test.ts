// Which addresses count as one inbox. The limits themselves are in auth.routes.test.ts.

import { expect, test } from 'bun:test';
import { inboxOf } from '../../../src/modules/auth/auth.hourly-limit';

test.each([
    ['Ada@Example.com', 'ada@example.com'],
    ['ada+news@example.com', 'ada@example.com'],
    ['ada+a+b@example.com', 'ada@example.com'],
    // Only Gmail ignores dots.
    ['a.da@example.com', 'a.da@example.com'],
    ['a.d.a+news@gmail.com', 'ada@gmail.com'],
    ['A.da@googlemail.com', 'ada@gmail.com'],
    ['a.da@notgmail.com', 'a.da@notgmail.com'],
    // Nothing before the +, so nothing to call the inbox by.
    ['+ada@example.com', '+ada@example.com'],
    ['not an address', 'not an address'],
])('%s is counted as %s', (email, inbox) => {
    expect(inboxOf(email)).toBe(inbox);
});
