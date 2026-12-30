// Busy but never `disabled` while pending, so the focus stays on it. A second press, or Enter in a field, which presses it
// too, sends nothing.

import type { ReactNode } from 'react';
import { Button } from './button';
import { Icon } from './icon';

interface SubmitButtonProps {
    pending: boolean;
    pendingLabel: string;
    children: ReactNode;
}

export function SubmitButton({ pending, pendingLabel, children }: SubmitButtonProps) {
    return (
        <Button type="submit" onClick={(event) => pending && event.preventDefault()} aria-busy={pending || undefined} className="w-full justify-center">
            {pending && <Icon name="loading" className="motion-safe:animate-spin" />}
            {pending ? pendingLabel : children}
        </Button>
    );
}
