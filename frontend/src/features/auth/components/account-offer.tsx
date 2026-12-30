'use client';

// What an account adds, at the end of a guest's list and article: the sidebar's locked-preview panel with three lines.
// Plain links, no button: the header's Create account stays the one Lemon primary on the page.

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useId } from 'react';
import { Icon } from '@/components/ui/icon';
import { signInHref } from '@/lib/routes';

const LINES = ['Follow any site with RSS', 'Sort feeds into your own categories', 'Keep read marks and layouts on every device'];

// 44px tall on touch, drawn outside the text so the lines keep their height.
const LINK = 'font-semibold text-ink underline decoration-1 underline-offset-4 hover:decoration-2 pointer-coarse:relative pointer-coarse:before:absolute pointer-coarse:before:inset-x-0 pointer-coarse:before:-inset-y-3.5';

// `className` places it: centred under a list's end, or the reading column's width under an article.
export function AccountOffer({ className = '' }: { className?: string }) {
    const headingId = useId();
    const pathname = usePathname();

    return (
        <section aria-labelledby={headingId} className={`flex w-full flex-col gap-2 rounded-panel border-[1.5px] border-control-edge bg-workspace px-6 py-5 max-sm:p-4 ${className}`}>
            <div className="flex items-center gap-3">
                <span aria-hidden="true" className="grid size-10 flex-none place-items-center rounded-control bg-field-lemon text-on-field">
                    <Icon name="create-account" />
                </span>
                <h2 id={headingId} className="font-display text-title leading-tight font-bold tracking-[-0.02em] text-balance wrap-anywhere">
                    With an Account
                </h2>
            </div>
            <ul className="mt-2 grid gap-2 text-ui text-ink-2">
                {LINES.map((line) => (
                    <li key={line} className="flex items-start gap-2.5">
                        <Icon name="mark-read" size="inline" className="mt-[0.2em] size-[1em]" />
                        {line}
                    </li>
                ))}
            </ul>
            <p className="mt-2 text-ui">
                <Link href="/sign-up" className={`inline-flex min-h-6 items-center ${LINK}`}>
                    Create Account
                </Link>
            </p>
            <p className="mt-1 text-meta text-ink-2">
                Already have an account?{' '}
                <Link href={signInHref(pathname)} className={LINK}>
                    Sign In
                </Link>
            </p>
        </section>
    );
}
