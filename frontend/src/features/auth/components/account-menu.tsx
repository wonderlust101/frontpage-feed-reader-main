// The signed-in reader's account menu in the header and the drawer's account row: the tour and Settings, then Sign out as
// a quiet item under a rule, so the everyday links lead.

import type { Route } from 'next';
import type { SessionUser } from '@frontpage/shared';
import type { MouseEvent, ReactNode } from 'react';
import { PopoverMenu } from '@/components/ui/popover-menu';
import { Icon } from '@/components/ui/icon';
import { TextLink } from '@/components/ui/text-link';
import { READER_HOME } from '@/lib/routes';
import { initialsOf } from '../initials';
import { ACCOUNT_TRIGGER_CLASSES, AccountTrigger } from './account-trigger';
import { SignOutButton } from './sign-out-button';

interface AccountMenuProps {
    user: Pick<SessionUser, 'name' | 'email' | 'emailVerified'>;
    settingsHref: Route;
    // As its link leads to the front page, where the tour starts. None where there is no tour (/design-system).
    onTakeTour?: (event: MouseEvent) => void;
    // In place of the button that signs the reader out (/design-system, whose menu is nobody's).
    signOut?: ReactNode;
}

export function AccountMenu({ user, settingsHref, onTakeTour, signOut }: AccountMenuProps) {
    const avatar = (
        <span aria-hidden="true" className="grid aspect-square min-h-9 min-w-9 max-h-[calc(var(--shell-header-h)-0.5rem)] flex-none place-items-center rounded-full border-[1.5px] border-control-edge bg-ground-2 text-meta font-bold text-ink">
            {initialsOf(user.name, user.email)}
        </span>
    );

    return (
        <PopoverMenu
            label="Account"
            placement="below"
            triggerTitle={`${user.name} · Account`}
            triggerClassName={ACCOUNT_TRIGGER_CLASSES}
            trigger={
                <AccountTrigger
                    avatar={avatar}
                    title={user.name}
                    subtitle={user.email}
                    label={`Account menu for ${user.name}`}
                    rowLabelSuffix=", account menu"
                />
            }
        >
            {/* The drawer's row already shows the name and email right under its menu, so only the header's menu repeats them. */}
            <div className="in-data-[account=row]:hidden">
                <p dir="auto" className="truncate text-left font-semibold">{user.name}</p>
                <p className="truncate text-meta text-muted">{user.email}</p>
            </div>
            {!user.emailVerified && (
                <p className="mt-2 in-data-[account=row]:mt-0 flex flex-wrap items-center gap-x-3 text-meta font-semibold">
                    <span className="flex items-center gap-1.5 text-warning">
                        <Icon name="info" size="inline" />
                        Email not confirmed
                    </span>
                    <TextLink href="/verify-email" standalone>
                        Confirm Email
                    </TextLink>
                </p>
            )}
            <ul className="mt-3 border-t border-edge pt-1 in-data-[account=row]:[div+&]:mt-0 in-data-[account=row]:[div+&]:border-t-0 in-data-[account=row]:[div+&]:pt-0">
                {onTakeTour && (
                    <li>
                        <TextLink href={READER_HOME} onClick={onTakeTour} standalone className="text-ui">
                            Take the Tour
                        </TextLink>
                    </li>
                )}
                <li>
                    <TextLink href={settingsHref} standalone className="text-ui">
                        Settings
                    </TextLink>
                </li>
            </ul>
            <div className="mt-3 border-t border-edge pt-1">
                {signOut ?? <SignOutButton />}
            </div>
        </PopoverMenu>
    );
}
