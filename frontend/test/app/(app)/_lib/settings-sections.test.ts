import { describe, expect, test } from 'bun:test';
import { SETTINGS_SECTIONS, settingsSectionAt } from '../../../../src/app/(app)/_lib/settings-sections';

describe('SETTINGS_SECTIONS', () => {
    test('each section has its own page under Settings, a name and a line on what it holds', () => {
        const hrefs = SETTINGS_SECTIONS.map((section) => section.href);

        expect(new Set(hrefs).size).toBe(hrefs.length);

        for (const section of SETTINGS_SECTIONS) {
            expect(section.href.startsWith('/settings/')).toBe(true);
            expect(section.label.trim()).not.toBe('');
            expect(section.description.trim()).not.toBe('');
        }
    });
});

describe('the sections', () => {
    test('Reading comes second, found by its words for type, theme and motion', () => {
        expect(SETTINGS_SECTIONS.map((section) => section.label)).toEqual(['Subscriptions', 'Reading', 'Account']);

        const reading = SETTINGS_SECTIONS[1];

        expect(reading?.href).toBe('/settings/reading');
        expect(reading?.description).toBe('Text size, typeface, theme');
        expect(reading?.keywords).toEqual(['font', 'text size', 'contrast', 'theme', 'dyslexia', 'motion']);
    });

    test('Account comes last, and promises only what it holds', () => {
        expect(SETTINGS_SECTIONS.at(-1)).toEqual({
            href: '/settings/account',
            label: 'Account',
            icon: 'account',
            description: 'Name, password, devices',
            keywords: ['name', 'password', 'email', 'profile', 'security', 'devices', 'sessions', 'delete account'],
        });
    });
});

describe('settingsSectionAt', () => {
    test('finds the section on its page and on pages below it', () => {
        expect(settingsSectionAt('/settings/subscriptions')?.label).toBe('Subscriptions');
        expect(settingsSectionAt('/settings/subscriptions/more')?.label).toBe('Subscriptions');
        expect(settingsSectionAt('/settings/reading')?.label).toBe('Reading');
    });

    test('finds none on the home, off Settings, or on a path that only starts with the same letters', () => {
        expect(settingsSectionAt('/settings')).toBeUndefined();
        expect(settingsSectionAt('/all')).toBeUndefined();
        expect(settingsSectionAt('/settings/subscriptionsX')).toBeUndefined();
    });
});
