// A guest's way to an account in the header, outlined so the place leads and the offer stays one click away: Sign in and
// Create account from lg up; below lg a short Sign up, where the drawer's guest row holds Sign in.

import Link from 'next/link';
import { buttonClassName } from '@/components/ui/button';
import { TextLink } from '@/components/ui/text-link';

export function GuestActions() {
    return (
        <div className="flex flex-none items-center gap-4">
            <TextLink href="/sign-in" standalone className="text-ui max-lg:hidden">
                Sign in
            </TextLink>
            <Link href="/sign-up" className={buttonClassName('secondary', 'max-[24.375rem]:px-3.5')}>
                <span className="lg:hidden">Sign up</span>
                <span className="max-lg:hidden">Create account</span>
            </Link>
        </div>
    );
}
