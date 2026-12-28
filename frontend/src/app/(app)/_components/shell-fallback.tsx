'use client';

// The shell while the visitor and their lists load, before anyone knows a reader from a guest: only what both shells
// draw (the logo, search and the sidebar's toggle), so neither visitor's arrival moves anything already shown.

import { usePathname } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';
import { ShellFrame } from '@/components/app-shell/app-shell';
import type { ShellView } from '@/components/app-shell/nav-entries';
import { SettingsNav } from '@/components/app-shell/sidebar/settings-nav';
import { HOME_KEYWORDS, HOME_NAME } from '@/lib/home-name';
import { isSettingsPath, READER_HOME, SETTINGS_HOME } from '@/lib/routes';
import { backTarget } from '../_lib/settings-back';
import { SETTINGS_SECTIONS } from '../_lib/settings-sections';

// Kept here rather than in the layout: a server file can't read values exported from a client file.
export const SHELL_SECTIONS = [{ href: READER_HOME, label: HOME_NAME, icon: 'all-items', keywords: HOME_KEYWORDS }] satisfies ShellView[];

// No current entry, since reading the URL would suspend on /category/[slug]. Settings is a reader's alone, so its
// sidebar shows at once there.
export function ShellFallback() {
    return (
        <ShellFrame
            homeHref={READER_HOME}
            sections={SHELL_SECTIONS}
            account={null}
            headerEnd={null}
            nav={<ForPath settings={SETTINGS_NAV} />}
        >
            {null}
        </ShellFrame>
    );
}

const SETTINGS_NAV = <SettingsNav back={backTarget(READER_HOME, { categories: [], feeds: [] })} homeHref={SETTINGS_HOME} pages={SETTINGS_SECTIONS} />;

// The fallback can't read the URL on a category's page (it suspends while prerendering), so only this part waits for it.
// On Settings' paths it resolves while prerendering, so their first HTML has Settings' sidebar.
function ForPath({ settings }: { settings: ReactNode }) {
    return (
        <Suspense fallback={null}>
            <PathChoice settings={settings} />
        </Suspense>
    );
}

function PathChoice({ settings }: { settings: ReactNode }) {
    return isSettingsPath(usePathname()) ? settings : null;
}
