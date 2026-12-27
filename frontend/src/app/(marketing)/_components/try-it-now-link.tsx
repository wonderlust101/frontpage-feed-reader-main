// The way in without an account. Fetched ahead, unlike a signed-in reader's link to the same page (reader-link.tsx).

import Link from 'next/link';
import type { ReactNode } from 'react';
import { READER_HOME } from '@/lib/routes';
import { OpeningLabel } from './opening-label';

interface TryItNowLinkProps {
    // A plain text link, not a button.
    isText?: boolean;
    className: string;
    // Follows the label.
    children?: ReactNode;
}

export function TryItNowLink({ isText, className, children }: TryItNowLinkProps) {
    return (
        <Link href={READER_HOME} className={className}>
            <OpeningLabel isText={isText}>Try It Now</OpeningLabel>
            {children}
        </Link>
    );
}
