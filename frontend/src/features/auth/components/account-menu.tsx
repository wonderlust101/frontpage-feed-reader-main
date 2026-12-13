// The signed-in reader's account menu in the header and the drawer's account row: Settings first, then the account's
// own pages, and Sign out as a quiet item under a rule, so the everyday links lead.

import type { Route } from 'next';
import type { SessionUser } from '@frontpage/shared';
import { PopoverMenu } from '@/components/ui/popover-menu';
import { Icon } from '@/components/ui/icon';
import { TextLink } from '@/components/ui/text-link';
import { ACCOUNT_TRIGGER_CLASSES, AccountTrigger } from './account-trigger';
import { SignOutButton } from './sign-out-button';

interface AccountMenuProps {
    user: Pick<SessionUser, 'name' | 'email' | 'emailVerified'>;
    settingsHref: Route;
}

export function AccountMenu({ user, settingsHref }: AccountMenuProps) {
    const initials = user.name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((word) => word.charAt(0).toUpperCase())
        .join('');

    const avatar = (
        <span aria-hidden="true" className="grid size-9 flex-none place-items-center rounded-full border-[1.5px] border-control-edge bg-ground-2 text-meta font-bold text-ink">
            {initials}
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
                <p className="truncate font-semibold">{user.name}</p>
                <p className="truncate text-meta text-muted">{user.email}</p>
            </div>
            {!user.emailVerified && (
                <p className="mt-2 in-data-[account=row]:mt-0 flex items-center gap-1.5 text-meta font-semibold text-warning">
                    <Icon name="info" size="inline" />
                    Email not verified yet
                </p>
            )}
            <ul className="mt-3 border-t border-edge pt-1 in-data-[account=row]:[div+&]:mt-0 in-data-[account=row]:[div+&]:border-t-0 in-data-[account=row]:[div+&]:pt-0">
                {!user.emailVerified && (
                    <li>
                        <TextLink href="/verify-email" standalone className="text-ui">
                            Verify email
                        </TextLink>
                    </li>
                )}
                <li>
                    <TextLink href={settingsHref} standalone className="text-ui">
                        Settings
                    </TextLink>
                </li>
                <li>
                    <TextLink href="/account/password" standalone className="text-ui">
                        Change password
                    </TextLink>
                </li>
            </ul>
            <div className="mt-3 border-t border-edge pt-1">
                <SignOutButton />
            </div>
        </PopoverMenu>
    );
}
