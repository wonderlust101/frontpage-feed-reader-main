// Where Ctrl K can go in Settings.

import { expect, test } from 'bun:test';
import { SETTINGS_PLACES } from '../../../../src/app/(app)/_lib/settings-places';

test('"Change Password" opens the Account page with its password form open', () => {
    expect(SETTINGS_PLACES.find((place) => place.label === 'Change Password')?.href).toBe('/settings/account?open=password');
});

test('"Change Email" opens the Account page with its email form open, and is found by the other ways to say it', () => {
    const place = SETTINGS_PLACES.find(({ label }) => label === 'Change Email');

    expect(place).toMatchObject({ href: '/settings/account?open=email', icon: 'newsletter', detail: 'Account' });

    for (const words of ['update email', 'edit email', 'new email', 'email address', 'change email address'])
        expect(place?.keywords?.some((keyword) => keyword.includes(words))).toBe(true);
});

test('every section is there under its own name', () => {
    expect(SETTINGS_PLACES.map((place) => place.label)).toEqual(['Settings', 'Settings › Subscriptions', 'Settings › Reading', 'Settings › Account', 'Change Email', 'Change Password', 'Delete Account']);
});

test('"Delete Account" goes to its row on the Account page', () => {
    const place = SETTINGS_PLACES.find(({ label }) => label === 'Delete Account');

    expect(place?.href).toBe('/settings/account?open=delete');
    expect(place?.keywords).toEqual(['close account', 'remove account']);
});
