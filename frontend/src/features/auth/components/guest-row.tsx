'use client';

// A guest's account row in the drawer: Create account and Sign in as the two links they read as, one tap each. Sign in
// comes back to this page.

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { buttonClassName } from '@/components/ui/button';
import { TextLink } from '@/components/ui/text-link';
import { signInHref } from '@/lib/routes';

export function GuestRow() {
    const pathname = usePathname();

    return (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-1">
            <Link href="/sign-up" className={buttonClassName('primary')}>
                Create account
            </Link>
            <TextLink href={signInHref(pathname)} standalone className="text-ui">
                Sign in
            </TextLink>
        </div>
    );
}
