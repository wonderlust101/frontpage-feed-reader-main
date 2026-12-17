// A tiny inline script copies the saved preferences onto <html> before the first paint, so no page flashes the
// default; React leaves those attributes alone (suppressHydrationWarning).

import type { Metadata } from 'next';
import { CATEGORY_FIELDS_SCRIPT } from '@/features/categories/category-field-vars';
import { SAVED_PREFERENCES_SCRIPT } from '@/lib/preferences/saved-preferences';
import { SITE_NAME } from '@/lib/site';
import { FONT_VARIABLES } from './fonts';
import './globals.css';

export const metadata: Metadata = {
    metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL),
    title: { default: SITE_NAME, template: `%s · ${SITE_NAME}` },
    description: 'Your personalized front page for everything you follow.',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
    return (
        <html
            lang="en"
            suppressHydrationWarning
            className={`${FONT_VARIABLES} h-full antialiased`}
        >
            <head>
                <script dangerouslySetInnerHTML={{ __html: SAVED_PREFERENCES_SCRIPT + CATEGORY_FIELDS_SCRIPT }} />
            </head>
            <body className="flex min-h-full flex-col">{children}</body>
        </html>
    );
}
