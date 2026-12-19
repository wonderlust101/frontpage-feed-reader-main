'use client';

// A guest's way to an account in the header, the one filled button there: Sign in and Create account from lg up; below lg
// a short Sign up, where the drawer's guest row holds Sign in. Sign in comes back to this page, as the account offer's does.

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { buttonClassName } from '@/components/ui/button';
import { TextLink } from '@/components/ui/text-link';
import { signInHref } from '@/lib/routes';

export function GuestActions() {
    const pathname = usePathname();

    return (
        <div className="flex flex-none items-center gap-4">
            <TextLink href={signInHref(pathname)} standalone className="text-ui max-lg:hidden">
                Sign in
            </TextLink>
            <Link href="/sign-up" className={buttonClassName('primary', 'max-[25.5rem]:px-3.5')}>
                <span className="lg:hidden">Sign up</span>
                <span className="max-lg:hidden">Create account</span>
            </Link>
        </div>
    );
}
