// An account-only view as a guest sees it: a locked row that opens a preview of the feature, so a guest can see what an
// account adds without leaving the page.

import Link from 'next/link';
import { buttonClassName } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import type { ShellPreview } from './nav-entries';
import { ShellMenu } from './shell-menu';

const TRIGGER_CLASSES = 'flex min-h-11 w-full items-center gap-3 rounded-toggle px-3 text-left text-ui font-medium text-ink-2 transition-colors duration-150 hover:bg-ink/6 hover:text-ink lg:min-h-10';

export function LockedView({ view }: { view: ShellPreview }) {
    const trigger = (
        <>
            <Icon name={view.icon} />
            <span className="min-w-0 truncate">{view.label}</span>
            <span className="ml-auto flex">
                <Icon name="locked" size="inline" />
            </span>
            <span className="sr-only">, with an account</span>
        </>
    );

    return (
        <ShellMenu
            label={view.label}
            placement="row"
            triggerClassName={TRIGGER_CLASSES}
            trigger={trigger}
        >
            <div className="flex items-center gap-3">
                <span aria-hidden="true" className="grid size-10 flex-none place-items-center rounded-control bg-field-lemon text-on-field">
                    <Icon name={view.icon} />
                </span>
                <p className="font-display text-title leading-tight font-bold tracking-[-0.02em]">{view.label}</p>
            </div>
            <p className="mt-3 text-ui text-ink-2">{view.preview}</p>
            <p className="mt-3 flex items-center gap-1.5 text-meta font-semibold text-ink-2">
                <Icon name="locked" size="inline" />
                Comes with an account
            </p>
            <Link href={view.href} className={buttonClassName('primary', 'mt-4')}>
                Create account
            </Link>
        </ShellMenu>
    );
}
