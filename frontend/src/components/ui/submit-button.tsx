// Disabled while pending (no double submits) and busy, so the "…ing" label keeps full contrast.

import type { ReactNode } from 'react';
import { Button } from './button';
import { Icon } from './icon';

type SubmitButtonProps = {
    pending: boolean;
    pendingLabel: string;
    children: ReactNode;
};

export function SubmitButton({ pending, pendingLabel, children }: SubmitButtonProps) {
    return (
        <Button type="submit" disabled={pending} aria-busy={pending || undefined} className="w-full justify-center">
            {pending && <Icon name="loading" className="motion-safe:animate-spin motion-reduce:animate-pulse" />}
            {pending ? pendingLabel : children}
        </Button>
    );
}
