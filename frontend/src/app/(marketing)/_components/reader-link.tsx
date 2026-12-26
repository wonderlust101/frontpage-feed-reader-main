// A signed-in reader's link to their page. Never fetched ahead: a signed-out visitor keeps it in the page (hidden), and
// a page fetched without a session would be kept as the signed-out answer.

import Link from 'next/link';
import type { ReactNode } from 'react';
import { READER_HOME } from '@/lib/routes';

export function ReaderLink({ className, children }: { className: string; children: ReactNode }) {
    return (
        <Link href={READER_HOME} prefetch={false} className={className}>
            {children}
        </Link>
    );
}
