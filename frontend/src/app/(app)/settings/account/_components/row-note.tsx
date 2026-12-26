// The line under a row's value: how it stands, or what was just done to it. An icon and words, never colour alone.

import type { ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';

export function RowNote({ tone = 'success', children }: { tone?: 'success' | 'warning'; children: ReactNode }) {
    return (
        <p className={`mt-0.5 flex items-center gap-1.5 text-meta font-semibold ${tone === 'success' ? 'text-success' : 'text-warning'}`}>
            <Icon name={tone === 'success' ? 'mark-read' : 'info'} size="inline" />
            {children}
        </p>
    );
}
