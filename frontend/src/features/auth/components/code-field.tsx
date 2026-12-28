'use client';

// The box for an emailed code, on every page that asks for one: six digits and nothing else.

import { CODE_LENGTH } from '@frontpage/shared';
import { useEffect, type ChangeEvent, type ClipboardEvent, type ComponentProps } from 'react';
import { TextField } from '@/components/ui/text-field';

interface CodeFieldProps extends Omit<ComponentProps<typeof TextField>, 'label'> {
    // Which try the error answers: the same error for the next one selects the digits again.
    attempt: number;
    onWholeCode: () => void;
}

export function CodeField({ attempt, onWholeCode, onChange, ...fieldProps }: CodeFieldProps) {
    const { id, error } = fieldProps;

    // A refused code is selected, so the next one replaces it. One too short is left as it is: the next digit belongs to it.
    useEffect(() => {
        const focused = document.activeElement;

        if (error && focused instanceof HTMLInputElement && focused.id === id && focused.value.length === CODE_LENGTH)
            focused.select();
    }, [id, error, attempt]);

    // The page's own handler before the code is sent, so its form holds it by then.
    function handleChange(event: ChangeEvent<HTMLInputElement>) {
        const input = event.target;
        const digits = digitsIn(input.value).slice(0, CODE_LENGTH);

        // Only then: writing to the box puts the caret at the end.
        if (digits !== input.value)
            input.value = digits;

        onChange?.(event);

        if (digits.length === CODE_LENGTH && isInsertedAtOnce(event))
            onWholeCode();
    }

    // A whole code replaces what is there: added to it, it would be the part cut off.
    function makeRoom(event: ClipboardEvent<HTMLInputElement>) {
        if (digitsIn(event.clipboardData.getData('text')).length >= CODE_LENGTH)
            event.currentTarget.select();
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
            onPaste={makeRoom}
        />
    );
}

function digitsIn(text: string): string {
    return text.replace(/\D/g, '');
}

// A paste or autofill isn't typed text: the whole code is there at once, so it can be confirmed straight away.
function isInsertedAtOnce(event: ChangeEvent<HTMLInputElement>): boolean {
    const { inputType } = event.nativeEvent as Partial<InputEvent>;

    return !inputType?.startsWith('insertText') && !inputType?.startsWith('delete');
}
