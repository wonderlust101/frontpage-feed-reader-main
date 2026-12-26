// The line under a row's value: how it stands, or what was just done to it. An icon and words, never colour alone.

import type { ReactNode } from 'react';
import { Icon, type IconName } from '@/components/ui/icon';

const TONES = {
    success: { icon: 'healthy', color: 'text-success' },
    warning: { icon: 'info', color: 'text-warning' },
    error: { icon: 'error', color: 'text-error' },
} satisfies Record<string, { icon: IconName; color: string }>;

export function RowNote({ tone = 'success', children }: { tone?: keyof typeof TONES; children: ReactNode }) {
    const { icon, color } = TONES[tone];

    return (
        <p className={`mt-0.5 flex items-start gap-1.5 text-meta font-semibold ${color}`}>
            {/* Beside the first line, however many there are. */}
            <span className="flex h-lh items-center">
                <Icon name={icon} size="inline" />
            </span>
            <span className="min-w-0">{children}</span>
        </p>
    );
}
