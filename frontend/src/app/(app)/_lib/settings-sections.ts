// Settings' sections, in order: the home's tiles, the sidebar's rows, the rail, Ctrl K and the phone bar all read this.
// A section joins in the PR that builds it, so nothing here is "coming soon". No 'use client': the server home reads it.

import type { Route } from 'next';
import type { IconName } from '@/components/ui/icon';
import { ACCOUNT_PAGE, READING_PAGE, SUBSCRIPTIONS_PAGE } from '@/lib/routes';

export interface SettingsSection {
    href: Route;
    label: string;
    icon: IconName;
    // The home tile's line on what the section holds.
    description: string;
    // Other words Ctrl K finds the section by.
    keywords: string[];
}

export const SETTINGS_SECTIONS: readonly SettingsSection[] = [
    { href: SUBSCRIPTIONS_PAGE, label: 'Subscriptions', icon: 'feed', description: 'Feeds and categories', keywords: ['feeds', 'categories', 'subscriptions', 'unsubscribe', 'manage'] },
    { href: READING_PAGE, label: 'Reading', icon: 'reading', description: 'Text size, typeface, theme', keywords: ['font', 'text size', 'contrast', 'theme', 'dyslexia', 'motion'] },
    { href: ACCOUNT_PAGE, label: 'Account', icon: 'account', description: 'Name, password, devices', keywords: ['name', 'password', 'email', 'profile', 'security', 'devices', 'sessions', 'delete account'] },
];

// The section a path is in (its page or below it), or undefined on the home and off Settings.
export function settingsSectionAt(pathname: string): SettingsSection | undefined {
    return SETTINGS_SECTIONS.find((section) => pathname === section.href || pathname.startsWith(`${section.href}/`));
}
