'use client';

// The box for an emailed code, on every page that asks for one.

import { CODE_LENGTH } from '@frontpage/shared';
import type { ChangeEvent, ComponentProps } from 'react';
import { TextField } from '@/components/ui/text-field';

type CodeFieldProps = Omit<ComponentProps<typeof TextField>, 'label'> & { onWholeCode: () => void };

export function CodeField({ onWholeCode, onChange, ...fieldProps }: CodeFieldProps) {
    // The page's own handler first, so its form holds the code by the time it is sent.
    function handleChange(event: ChangeEvent<HTMLInputElement>) {
        onChange?.(event);

        if (isWholeCodeInserted(event))
            onWholeCode();
    }

    return (
        <TextField
            {...fieldProps}
            aria-required
            label="Code"
            inputMode="numeric"
            autoComplete="one-time-code"
            autoCapitalize="none"
            spellCheck={false}
            className="[&_input]:font-semibold [&_input]:tracking-[0.35em] [&_input]:tabular-nums [&_input]:text-title"
            onChange={handleChange}
        />
    );
}

// A paste or autofill drops the whole code in at once (it isn't typed text), so it can be confirmed straight away.
function isWholeCodeInserted(event: ChangeEvent<HTMLInputElement>): boolean {
    const { inputType } = event.nativeEvent as Partial<InputEvent>;
    const isTyped = inputType?.startsWith('insertText') || inputType?.startsWith('delete');
    const digits = event.target.value.replace(/\s/g, '');

    return !isTyped && digits.length === CODE_LENGTH && /^\d+$/.test(digits);
}
