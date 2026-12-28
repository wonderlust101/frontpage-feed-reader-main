// Settings' places outside its own pages: the search's Go to list (its home, each section, the email's and the password's
// form and the row that deletes the account, found by name and keywords) and the closed sidebar's rail (after the way back;
// marked in Lemon, as their rows are).

import type { RailPlace, ShellView } from '@/components/app-shell/nav-entries';
import { CHANGE_EMAIL_HREF, CHANGE_PASSWORD_HREF, DELETE_ACCOUNT_HREF, SETTINGS_HOME } from '@/lib/routes';
import { SETTINGS_SECTIONS } from './settings-sections';

export const SETTINGS_PLACES: ShellView[] = [
    { href: SETTINGS_HOME, label: 'Settings', icon: 'manage', detail: 'Your account and each section', keywords: ['preferences', 'options', 'account', 'profile', 'email'] },
    ...SETTINGS_SECTIONS.map((section) => ({ href: section.href, label: `Settings › ${section.label}`, icon: section.icon, detail: section.description, keywords: section.keywords })),
    { href: CHANGE_EMAIL_HREF, label: 'Change Email', icon: 'newsletter', detail: 'Account', keywords: ['email address', 'new email', 'update email', 'edit email', 'change email address'] },
    { href: CHANGE_PASSWORD_HREF, label: 'Change Password', icon: 'locked', detail: 'Account', keywords: ['password', 'security', 'sign in'] },
    { href: DELETE_ACCOUNT_HREF, label: 'Delete Account', icon: 'delete', detail: 'Account', keywords: ['close account', 'remove account'] },
];

export const SETTINGS_RAIL: RailPlace[] = [
    { href: SETTINGS_HOME, name: 'Settings', color: 'var(--color-field-lemon)', icon: 'manage' },
    ...SETTINGS_SECTIONS.map((section): RailPlace => ({ href: section.href, name: section.label, color: 'var(--color-field-lemon)', icon: section.icon })),
];
