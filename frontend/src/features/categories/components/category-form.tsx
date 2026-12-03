'use client';

// The inline form a category is named in, in the sidebar itself: "+ New" opens it at the top of the panel, and Rename
// opens it in the row's place. A tinted block: the name field (after a `lead` control with its own label, the colour
// button, when there is one), then Cancel and the submit button at the right. Enter submits and Escape cancels; a
// refused name stays in the field with its reason under it. The name is held by the caller, since the panel and the
// phone drawer each draw the form and a resize across them must not lose what was typed.

import { MAX_CATEGORY_NAME_LENGTH } from '@frontpage/shared';
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';

// Why a name wasn't saved. `onField` when it is the name's fault (empty, taken, too long): the field turns red and
// invalid. Otherwise (the server, the connection) the field is left alone and the reason shows as a line in the form.
export type FormProblem = { message: string; onField: boolean };

type CategoryFormProps = {
    label: string;
    // A control before the name field, with its own label above it (the colour button: "Color").
    lead?: { label: string; control: ReactNode };
    name: string;
    onNameChange: (name: string) => void;
    submitLabel: string;
    busyLabel: string;
    // Resolves to why the name wasn't saved, or nothing when it was.
    onSubmit: (name: string) => Promise<FormProblem | undefined>;
    onCancel: () => void;
    // A category's limit unless given (a feed's own title is longer).
    maxLength?: number;
    // What an empty name means (a feed's own title): with one, the name may be left empty.
    placeholder?: string;
    // Why the server refused the name last time: the form reopens showing it, tied to the focused field, so it is read out.
    initialProblem?: FormProblem;
};

// The count shows as the name nears the limit, before typing silently stops.
const COUNT_LEAD = 10;

export function CategoryForm(props: CategoryFormProps) {
    const { label, lead, name, onNameChange, submitLabel, busyLabel, onSubmit, onCancel, initialProblem } = props;
    const { maxLength = MAX_CATEGORY_NAME_LENGTH, placeholder } = props;
    const id = useId();
    const [problem, setProblem] = useState<FormProblem | undefined>(initialProblem);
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

        if (!name.trim() && placeholder === undefined) {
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

    const hint = name.length >= maxLength - COUNT_LEAD ? `${name.length} of ${maxLength} characters` : undefined;

    return (
        <form onSubmit={submit} onKeyDown={cancelOnEscape} noValidate className="mb-3 grid grid-cols-[minmax(0,1fr)] gap-2 rounded-panel border border-transparent bg-ink/6 p-3">
            {/* Each control under its own label: "Color" over the colour button, the name's label over the field. */}
            <div className={lead ? 'grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2' : 'grid gap-2'}>
                {lead && (
                    // The button already says "Color: Coral" to screen readers, so this one is for the eye.
                    <span aria-hidden="true" className="text-meta font-semibold text-ink-2">
                        {lead.label}
                    </span>
                )}
                <label htmlFor={`${id}-name`} className="text-meta font-semibold text-ink-2">
                    {label}
                </label>
                {lead?.control}
                <input
                    ref={inputRef}
                    id={`${id}-name`}
                    value={name}
                    onChange={(event) => {
                        onNameChange(event.target.value);
                        setProblem(undefined);
                    }}
                    maxLength={maxLength}
                    placeholder={placeholder}
                    readOnly={isSaving}
                    autoComplete="off"
                    aria-invalid={error ? true : undefined}
                    aria-describedby={problem || hint ? `${id}-note` : undefined}
                    className={`text-field-input h-11 w-full min-w-0 rounded-control bg-control-fill px-3 text-ui text-ink lg:h-10 pointer-coarse:h-11 ${error ? 'border-2 border-error' : 'border-[1.5px] border-control-edge'}`}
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
