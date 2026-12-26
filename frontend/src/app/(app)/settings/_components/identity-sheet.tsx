// Settings' home sticker sheet: the reader's initials as a Lemon decal peeling off its slot, three leftover decals, whose
// account it is, and Sign Out under a perforation. Children carry the reader's part, read in <Suspense>.

import type { ReactNode } from 'react';
import { Icon, type IconName } from '@/components/ui/icon';
import { SignOutButton } from '@/features/auth/components/sign-out-button';
import { initialsOf } from '@/features/auth/initials';
import { InitialsDecal } from './initials-decal';

interface IdentitySheetProps {
    children: ReactNode;
}

interface SheetIdentityViewProps {
    name: string;
    email: string;
}

const LEFTOVERS: readonly { name: string; icon: IconName }[] = [
    { name: 'mail', icon: 'newsletter' },
    { name: 'bookmark', icon: 'saved' },
    { name: 'check', icon: 'mark-read' },
];

export function IdentitySheet({ children }: IdentitySheetProps) {
    return (
        <section aria-label="Account" className="id-sheet">
            {LEFTOVERS.map((leftover) => (
                <span key={leftover.name} aria-hidden="true" className="id-leftover" data-leftover={leftover.name}>
                    <Icon name={leftover.icon} />
                </span>
            ))}
            {children}
            <div className="id-foot text-ui">
                <SignOutButton />
            </div>
        </section>
    );
}

export function SheetIdentityView({ name, email }: SheetIdentityViewProps) {
    const at = email.lastIndexOf('@');
    // A blank name would leave an empty line; the email's own name says whose account this is.
    const shownName = name.trim() || email.slice(0, Math.max(at, 0)) || email;

    return (
        <>
            <div aria-hidden="true" className="id-decal-wrap">
                <span className="id-slot" />
                {/* Pressed on once when the page arrives. */}
                <span className="id-decal sticker-press" data-decal>
                    <InitialsDecal initials={initialsOf(name, email)} />
                </span>
            </div>
            <div className="id-who">
                <p className="font-display text-title leading-[1.15] font-bold [overflow-wrap:anywhere] xl:mt-5">{shownName}</p>
                {/* May break before the @, and anywhere only when a part alone is wider than the sheet. */}
                <p className="mt-1 text-ui break-words text-ink-2">
                    {at > 0 ? (
                        <>
                            {email.slice(0, at)}
                            <wbr />
                            {email.slice(at)}
                        </>
                    ) : (
                        email
                    )}
                </p>
            </div>
        </>
    );
}

// Holds the decal's slot and the name and email lines while the session is read, with no reader data in them.
export function SheetIdentityFallback() {
    return (
        <>
            <div aria-hidden="true" className="id-decal-wrap">
                <span className="id-slot" />
            </div>
            <div aria-hidden="true" className="id-who">
                <p className="font-display text-title leading-[1.15] xl:mt-5">&nbsp;</p>
                <p className="mt-1 text-ui">&nbsp;</p>
            </div>
        </>
    );
}
