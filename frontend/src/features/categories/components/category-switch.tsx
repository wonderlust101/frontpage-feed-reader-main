'use client';

// A radio group, so Tab enters on the chosen capsule and the arrow keys move and choose, like native radios.

import { useRef, type KeyboardEvent } from 'react';
import { Capsule } from '@/components/ui/capsule';
import type { CapsuleCategory } from '../fields';

interface CategorySwitchProps {
    options: CapsuleCategory[];
    value: string;
    onChange: (id: string) => void;
    label: string;
    className?: string;
}

const ARROW_STEPS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

export function CategorySwitch({ options, value, onChange, label, className = '' }: CategorySwitchProps) {
    const groupRef = useRef<HTMLDivElement>(null);

    function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
        // With Alt, Ctrl or ⌘ the arrows are the browser's (Alt+← is Back).
        if (event.altKey || event.ctrlKey || event.metaKey)
            return;

        const step = ARROW_STEPS[event.key];

        if (!step)
            return;

        event.preventDefault();

        const current = options.findIndex((option) => option.id === value);
        const next = options[(current + step + options.length) % options.length];

        if (!next)
            return;

        onChange(next.id);
        groupRef.current?.querySelector<HTMLElement>(`[data-option="${next.id}"]`)?.focus();
    }

    return (
        <div ref={groupRef} role="radiogroup" aria-label={label} onKeyDown={handleKeyDown} className={`flex flex-wrap gap-3 ${className}`}>
            {options.map((option) => (
                <Capsule
                    key={option.id}
                    kind="radio"
                    data-option={option.id}
                    field={option.field}
                    on={option.id === value}
                    tabIndex={option.id === value ? 0 : -1}
                    onClick={() => onChange(option.id)}
                >
                    {option.name}
                </Capsule>
            ))}
        </div>
    );
}
