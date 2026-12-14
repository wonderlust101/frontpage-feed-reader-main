// Every Settings page: its tab title says it is in Settings, and below lg its section bar leads the way back.

import type { Metadata } from 'next';
import { SITE_NAME } from '@/lib/site';
import { SectionBar } from './_components/section-bar';

export const metadata: Metadata = { title: { default: 'Settings', template: `%s · Settings · ${SITE_NAME}` } };

export default function SettingsLayout({ children }: LayoutProps<'/user/settings'>) {
    return (
        <>
            <SectionBar />
            {children}
        </>
    );
}
