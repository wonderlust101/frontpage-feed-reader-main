'use client';

// The shell while the visitor and their lists load, before anyone knows a reader from a guest: only what both shells
// draw (the logo, search and the sidebar's toggle), so neither visitor's arrival moves anything already shown.

import { usePathname } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';
import { ShellFrame } from '@/components/app-shell/app-shell';
import { SettingsNav } from '@/components/app-shell/sidebar/settings-nav';
import { isDiscoverPath, isSettingsPath, READER_HOME, SETTINGS_HOME } from '@/lib/routes';
import { backTarget } from '../_lib/settings-back';
import { SETTINGS_SECTIONS } from '../_lib/settings-sections';
import { GUEST_SECTIONS, READER_SECTIONS } from '../_lib/shell-sections';

// No current entry, since reading the URL would suspend on /category/[slug]. Settings is a reader's alone, so its
// sidebar shows at once there.
export function ShellFallback() {
    return (
        <ShellFrame
            homeHref={READER_HOME}
            sections={GUEST_SECTIONS}
            tabRoom={READER_SECTIONS}
            placeSidebar={(sidebar) => <SidebarOffDiscover>{sidebar}</SidebarOffDiscover>}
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

// Discover has no sidebar, from its first HTML on. A mark before the sidebar hides it, rather than an answer around it: React
// sends a part as large as the sidebar apart from its place, so the sidebar would show first.
function SidebarOffDiscover({ children }: { children: ReactNode }) {
    return (
        <>
            <Suspense fallback={null}>
                <DiscoverMark />
            </Suspense>
            <div className="contents [[data-on-discover]~&]:hidden">{children}</div>
        </>
    );
}

function DiscoverMark() {
    return isDiscoverPath(usePathname()) ? <span data-on-discover hidden /> : null;
}

function PathChoice({ settings }: { settings: ReactNode }) {
    return isSettingsPath(usePathname()) ? settings : null;
}
