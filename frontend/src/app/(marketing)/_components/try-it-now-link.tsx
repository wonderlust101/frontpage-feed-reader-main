// The way in without an account. Fetched ahead, unlike a signed-in reader's link to the same page (reader-link.tsx).

import Link from 'next/link';
import type { ReactNode } from 'react';
import { READER_HOME } from '@/lib/routes';
import { TryItNowLabel } from './try-it-now-label';

// `children` follow the label.
export function TryItNowLink({ className, children }: { className: string; children?: ReactNode }) {
    return (
        <Link href={READER_HOME} className={className}>
            <TryItNowLabel />
            {children}
        </Link>
    );
}
