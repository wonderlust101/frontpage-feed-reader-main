'use client';

import { useId, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';

interface InlineRenameProps {
    label: string;
    // The saved name: submitting it unchanged just closes the form.
    initial: string;
    // What the field opens with instead, and why it was refused: a rename the server turned down reopens this way.
    draft?: string;
    initialError?: string;
    placeholder?: string;
    maxLength: number;
    // Resolves to why it wasn't saved, or nothing when it was.
    onSave: (name: string) => Promise<string | undefined>;
    onDone: () => void;
}

// The house text field's edge in a row's height: it thickens inward on focus, and turns to a 2px error edge when the
// name is refused, with the reason tied to the field.
export function InlineRename({ label, initial, draft, initialError, placeholder, maxLength, onSave, onDone }: InlineRenameProps) {
    const errorId = useId();
    const [value, setValue] = useState(draft ?? initial);
    const [error, setError] = useState<string | null>(initialError ?? null);
    const [isSaving, setIsSaving] = useState(false);

    async function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if (value.trim() === initial) {
            onDone();

            return;
        }

        setIsSaving(true);

        const problem = await onSave(value);

        setIsSaving(false);

        if (problem) {
            setError(problem);

            return;
        }

        onDone();
    }

    return (
        // Escape cancels from anywhere in the form, Save and Cancel included, as it closes a menu.
        <form
            onSubmit={save}
            onKeyDown={(event) => {
                if (event.key === 'Escape') {
                    event.preventDefault();
                    onDone();
                }
            }}
            className="flex w-full flex-wrap items-center gap-2"
        >
            <input
                // The reader just chose Rename, so the field they asked for takes focus.

                autoFocus
                aria-label={label}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? errorId : undefined}
                value={value}
                placeholder={placeholder}
                maxLength={maxLength}
                onChange={(event) => setValue(event.target.value)}
                onFocus={(event) => event.currentTarget.select()}
                className={`text-field-input h-9 min-w-40 flex-1 rounded-control bg-control-fill px-3 text-field text-ink placeholder:text-muted ${error ? 'border-2 border-error' : 'border-[1.5px] border-control-edge'}`}
            />
            <Button type="submit" size="compact" disabled={isSaving} aria-busy={isSaving || undefined}>
                {isSaving ? 'Saving…' : 'Save'}
            </Button>
            <Button variant="quiet" size="compact" onClick={onDone}>
                Cancel
            </Button>
            {error && (
                <p id={errorId} role="alert" className="flex w-full items-start gap-1.5 text-meta font-semibold text-error">
                    <Icon name="error" size="inline" className="mt-0.5" />
                    {error}
                </p>
            )}
        </form>
    );
}
