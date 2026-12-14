// Settings' places outside its own pages: the search's Go to list (its home and each section, found by name and
// keywords) and the closed sidebar's rail (after the way back; marked in Lemon, as their rows are).

import type { RailPlace, ShellView } from '@/components/app-shell/nav-entries';
import { SETTINGS_HOME } from '@/lib/routes';
import { SETTINGS_SECTIONS } from './settings-sections';

export const SETTINGS_PLACES: ShellView[] = [
    { href: SETTINGS_HOME, label: 'Settings', icon: 'manage', detail: 'Settings', keywords: ['preferences', 'options', 'account', 'profile', 'email', 'password'] },
    ...SETTINGS_SECTIONS.map((section) => ({ href: section.href, label: `Settings › ${section.label}`, icon: section.icon, detail: 'Settings', keywords: section.keywords })),
];

export const SETTINGS_RAIL: RailPlace[] = [
    { href: SETTINGS_HOME, name: 'Settings', color: 'var(--color-field-lemon)', icon: 'manage' },
    ...SETTINGS_SECTIONS.map((section): RailPlace => ({ href: section.href, name: section.label, color: 'var(--color-field-lemon)', icon: section.icon })),
];
