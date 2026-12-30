'use client';

import { useId, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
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
    // The field's size and type: a row's by default; the list header sets its headline's.
    className?: string;
    // Where Save, Cancel and the error go instead of after the field: the list header's counts line, so its title row
    // keeps its height.
    footer?: HTMLElement | null;
    // Resolves to why it wasn't saved, or nothing when it was.
    onSave: (name: string) => Promise<string | undefined>;
    onDone: () => void;
    // Escape and Cancel, when they end somewhere other than a save does.
    onCancel?: () => void;
}

// The house text field's edge in a row's height: it thickens inward on focus, and turns to a 2px error edge when the
// name is refused, with the reason tied to the field.
export function InlineRename(props: InlineRenameProps) {
    const { label, initial, draft, initialError, placeholder, maxLength, className = 'h-9 min-w-40 flex-1 text-field', footer, onSave, onDone, onCancel = onDone } = props;
    const formId = useId();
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

    const buttons = (
        <>
            {/* Tied to the form by id: in a footer it is drawn outside it. */}
            <Button type="submit" form={formId} size="compact" disabled={isSaving} aria-busy={isSaving || undefined}>
                {isSaving ? 'Saving…' : 'Save'}
            </Button>
            <Button variant="quiet" size="compact" onClick={onCancel}>
                Cancel
            </Button>
        </>
    );
    // Under the field and buttons in a row. In a footer it comes first and wraps in the room the buttons leave, set a
    // little tighter so three lines fit the height of a phone's two-line counts line; under 8em of room (large text) it
    // takes its own line above them rather than a column a word or two wide.
    const message = error && (
        <p id={errorId} role="alert" className={`flex items-start gap-1.5 text-meta font-semibold text-error ${footer ? 'grow basis-[8em] self-center leading-snug' : 'w-full'}`}>
            <Icon name="error" size="inline" className="mt-0.5" />
            {error}
        </p>
    );

    return (
        // Escape cancels from anywhere in the form, Save and Cancel included (in a footer too), as it closes a menu; not while
        // a word is being composed (Japanese, Chinese), which it cancels then.
        <form
            id={formId}
            onSubmit={save}
            onKeyDown={(event) => {
                if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    onCancel();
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
                className={`text-field-input rounded-control bg-control-fill px-3 text-ink placeholder:text-muted ${className} ${error ? 'border-2 border-error' : 'border-[1.5px] border-control-edge'}`}
            />
            {footer ? (
                createPortal(
                    <>
                        {message}
                        {buttons}
                    </>,
                    footer,
                )
            ) : (
                <>
                    {buttons}
                    {message}
                </>
            )}
        </form>
    );
}
