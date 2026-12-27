// A signed-in reader's link to their page. Never fetched ahead: a signed-out visitor keeps it in the page (hidden), and
// a page fetched without a session would be kept as the signed-out answer.

import Link from 'next/link';
import type { ReactNode } from 'react';
import { READER_HOME } from '@/lib/routes';
import { OpeningLabel } from './opening-label';

interface ReaderLinkProps {
    label: string;
    // A plain text link, not a button.
    isText?: boolean;
    className: string;
    // Follows the label.
    children?: ReactNode;
}

export function ReaderLink({ label, isText, className, children }: ReaderLinkProps) {
    return (
        <Link href={READER_HOME} prefetch={false} className={className}>
            <OpeningLabel isText={isText}>{label}</OpeningLabel>
            {children}
        </Link>
    );
}
