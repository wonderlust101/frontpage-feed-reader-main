// Which addresses count as one inbox, and two counts that share an hour. The limits themselves are in auth.routes.test.ts.

import { afterEach, expect, setSystemTime, test } from 'bun:test';
import { createHourlyLimit, inboxOf } from '../../../src/modules/auth/auth.hourly-limit';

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

afterEach(() => {
    setSystemTime();
});

test('a count that follows another starts its hour with it, so it is never the one that is full first', async () => {
    const start = Date.now();
    const later = (minutes: number) => setSystemTime(new Date(start + minutes * 60_000));
    const sent = createHourlyLimit(2);
    const asked = createHourlyLimit(2, sent);

    await asked.count('ada@example.com');

    later(58);
    await asked.count('ada@example.com');
    await sent.count('ada@example.com');
    await sent.count('ada@example.com');
    expect(await sent.check('ada@example.com')).toBeGreaterThan(0);

    later(61);
    expect(await asked.count('ada@example.com')).toBe(0);
    expect(await sent.check('ada@example.com')).toBe(0);
});
