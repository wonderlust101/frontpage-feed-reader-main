'use client';

// The inline form a category is named in, in the sidebar itself: "+ New" opens it at the top of the panel, and Rename
// opens it in the row's place. A tinted block: a label, the name field after a `lead` (the colour button, or the row's
// dot), then Cancel and the submit button at the right. Enter submits and Escape cancels; a refused name stays in the
// field with its reason under it.

import { MAX_CATEGORY_NAME_LENGTH } from '@frontpage/shared';
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';

// Why a name wasn't saved. `onField` when it is the name's fault (empty, taken, too long): the field turns red and
// invalid. Otherwise (the server, the connection) the field is left alone and the reason shows as a line in the form.
export type FormProblem = { message: string; onField: boolean };

type CategoryFormProps = {
    label: string;
    lead: ReactNode;
    initialName?: string;
    submitLabel: string;
    busyLabel: string;
    // Resolves to why the name wasn't saved, or nothing when it was.
    onSubmit: (name: string) => Promise<FormProblem | undefined>;
    onCancel: () => void;
};

// The count shows as the name nears the limit, before typing silently stops.
const COUNT_FROM = MAX_CATEGORY_NAME_LENGTH - 10;

export function CategoryForm({ label, lead, initialName = '', submitLabel, busyLabel, onSubmit, onCancel }: CategoryFormProps) {
    const id = useId();
    const [name, setName] = useState(initialName);
    const [problem, setProblem] = useState<FormProblem | undefined>();
    const error = problem?.onField ? problem.message : undefined;
    const [isSaving, setIsSaving] = useState(false);
    const [announcement, setAnnouncement] = useState('');
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        // The panel and the phone drawer both draw the form; only the one on screen takes focus. The name is selected,
        // so typing replaces it.
        const input = inputRef.current;

        if (input?.checkVisibility()) {
            input.focus();
            input.select();
        }
    }, []);

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        // Submit stays focusable while it saves (aria-disabled), so a second press lands here and is ignored.
        if (isSaving)
            return;

        if (!name.trim()) {
            showProblem({ message: 'Give it a name.', onField: true });

            return;
        }

        setIsSaving(true);
        setProblem(undefined);

        const result = await onSubmit(name.trim());

        setIsSaving(false);

        if (result)
            showProblem(result);
    }

    function showProblem(next: FormProblem) {
        setProblem(next);
        setAnnouncement(next.message);
        inputRef.current?.focus();
    }

    // An Escape while the colour popover is open only closes the popover, wherever focus is.
    function cancelOnEscape(event: KeyboardEvent<HTMLFormElement>) {
        if (event.key === 'Escape' && !event.currentTarget.querySelector(':popover-open')) {
            event.preventDefault();
            onCancel();
        }
    }

    const hint = name.length >= COUNT_FROM ? `${name.length} of ${MAX_CATEGORY_NAME_LENGTH} characters` : undefined;

    return (
        <form onSubmit={submit} onKeyDown={cancelOnEscape} noValidate className="mb-3 grid grid-cols-[minmax(0,1fr)] gap-2 rounded-panel border border-transparent bg-ink/6 p-3">
            <label htmlFor={`${id}-name`} className="text-meta font-semibold text-ink-2">
                {label}
            </label>
            <div className="flex items-center gap-2">
                {lead}
                <input
                    ref={inputRef}
                    id={`${id}-name`}
                    value={name}
                    onChange={(event) => {
                        setName(event.target.value);
                        setProblem(undefined);
                    }}
                    maxLength={MAX_CATEGORY_NAME_LENGTH}
                    readOnly={isSaving}
                    autoComplete="off"
                    aria-invalid={error ? true : undefined}
                    aria-describedby={problem || hint ? `${id}-note` : undefined}
                    className={`text-field-input h-11 w-0 min-w-0 flex-1 rounded-control bg-control-fill px-3 text-ui text-ink lg:h-10 pointer-coarse:h-11 ${error ? 'border-2 border-error' : 'border-[1.5px] border-control-edge'}`}
                />
            </div>
            {problem ? (
                <p id={`${id}-note`} className="flex items-start gap-1.5 text-meta font-semibold text-pretty text-error">
                    <Icon name={problem.onField ? 'error' : 'cloud-off'} size="inline" className="mt-0.5" />
                    {problem.message}
                </p>
            ) : (
                hint && (
                    <p id={`${id}-note`} className="text-meta text-ink-2">
                        {hint}
                    </p>
                )
            )}
            <div className="flex items-center justify-end gap-4">
                <Button variant="quiet" onClick={onCancel} className="lg:h-10 pointer-coarse:h-11">
                    Cancel
                </Button>
                <Button type="submit" aria-disabled={isSaving || undefined} aria-busy={isSaving || undefined} className="px-4 lg:h-10 pointer-coarse:h-11">
                    {isSaving && <Icon name="loading" className="motion-safe:animate-spin" />}
                    {isSaving ? busyLabel : submitLabel}
                </Button>
            </div>
            <p role="status" className="sr-only">
                {announcement}
            </p>
        </form>
    );
}
