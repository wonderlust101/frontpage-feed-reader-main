'use client';

// The sidebar's one row editor, for a new category and a rename: a row-height box with the colour, the name typed in place
// and a check. Enter saves, Escape (on touch, a rename's ×) cancels; its note floats under the box, so nothing moves.

import { MAX_CATEGORY_NAME_LENGTH } from '@frontpage/shared';
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { useMediaQuery } from '@/lib/hooks/use-media-query';
import type { FieldId } from '../fields';
import type { FormProblem } from '../reader-categories';
import { CategoryColorButton } from './category-color-button';

interface CategoryRowEditorProps {
    // The name field's name for screen readers ("New category", "Rename Design").
    label: string;
    name: string;
    onNameChange: (name: string) => void;
    // A category's colour; left out for a feed's own title.
    color?: { value: FieldId; onChange: (fieldId: FieldId) => void };
    submitLabel: string;
    busyLabel: string;
    // Resolves to why the name wasn't saved, or nothing when it was.
    onSubmit: (name: string) => Promise<FormProblem | undefined>;
    onCancel: () => void;
    // In a row's place (a rename): the note floats over the row below as a tag. Otherwise the room for it is kept.
    isInPlace?: boolean;
    // A category's limit unless given (a feed's own title is longer).
    maxLength?: number;
    // What an empty name means (a feed's own title): with one, the name may be left empty.
    placeholder?: string;
    // Text shown in the empty field (a new category's "Category name"); unlike `placeholder`, an empty name is still refused.
    emptyPrompt?: string;
    // Why the server refused the name last time: the editor reopens showing it, tied to the field, so it is read out.
    initialProblem?: FormProblem;
}

// The count shows as the name nears the limit, before typing silently stops.
const COUNT_LEAD = 10;

// The key hint keeps to one line; a problem wraps whole, on the paper, over whatever it covers.
const NOTE = 'pointer-events-none absolute top-full z-10 mt-0.75 max-w-[calc(100%-0.75rem)] text-meta';
const IN_PLACE_NOTE = 'left-1.5 rounded-tag border-[1.5px] px-2 py-0.5';

export function CategoryRowEditor(props: CategoryRowEditorProps) {
    const { label, name, onNameChange, color, submitLabel, busyLabel, onSubmit, onCancel, isInPlace = false, initialProblem } = props;
    const { maxLength = MAX_CATEGORY_NAME_LENGTH, placeholder, emptyPrompt } = props;
    const id = useId();
    const [problem, setProblem] = useState<FormProblem | undefined>(initialProblem);
    const [isSaving, setIsSaving] = useState(false);
    const [announcement, setAnnouncement] = useState('');
    const inputRef = useRef<HTMLInputElement>(null);
    // No Esc key there, and the drawer keeps the draft. (A new category's "+" closes its editor.)
    const isTouchRename = useMediaQuery('(pointer: coarse)', false) && isInPlace;

    useEffect(() => {
        // The panel and the phone drawer both draw the editor; only the one on screen takes focus. The name is selected,
        // so typing replaces it.
        const input = inputRef.current;

        if (input?.checkVisibility()) {
            input.focus();
            input.select();
        }
    }, []);

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        // The check stays focusable while it saves (aria-disabled), so a second press lands here and is ignored.
        if (isSaving)
            return;

        if (!name.trim() && placeholder === undefined) {
            showProblem({ message: 'Give it a name.', onField: true });

            return;
        }

        // A name refused before stays marked until this answer is in.
        setIsSaving(true);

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

    // An Escape while the colour grid is open only closes the grid, wherever focus is. One while a word is
    // being composed (Japanese, Chinese) only cancels the word.
    function cancelOnEscape(event: KeyboardEvent<HTMLFormElement>) {
        if (event.key === 'Escape' && !event.nativeEvent.isComposing && !event.currentTarget.querySelector(':popover-open')) {
            event.preventDefault();
            onCancel();
        }
    }

    const keys = isTouchRename ? null : `Enter to ${submitLabel.toLowerCase()} · Esc to cancel`;
    const note = name.length >= maxLength - COUNT_LEAD ? `${name.length} of ${maxLength} characters` : keys;
    const edge = problem ? 'shadow-[inset_0_0_0_2px_var(--color-error)]' : 'shadow-[inset_0_0_0_2px_var(--color-ink)]';

    return (
        <form onSubmit={submit} onKeyDown={cancelOnEscape} noValidate className={`relative ${isInPlace ? '' : 'mb-7'}`}>
            <div className={`flex min-h-11 items-center gap-1 rounded-toggle bg-workspace pr-1 pl-1.5 lg:min-h-10 pointer-coarse:min-h-11 ${edge}`}>
                {color && (
                    <CategoryColorButton
                        value={color.value}
                        onChange={color.onChange}
                        legend={name.trim() || 'the new category'}
                        className="flex h-8 flex-none items-center gap-0.5 rounded-tag px-1.5 text-ink-2 hover:bg-ink/8 hover:text-ink pointer-coarse:h-11 [&_.field-dot]:size-3"
                    />
                )}
                <input
                    ref={inputRef}
                    aria-label={label}
                    value={name}
                    onChange={(event) => {
                        onNameChange(event.target.value);
                        setProblem(undefined);
                        // Emptied, so the same reason is read out again.
                        setAnnouncement('');
                    }}
                    maxLength={maxLength}
                    placeholder={placeholder ?? emptyPrompt}
                    readOnly={isSaving}
                    autoComplete="off"
                    aria-invalid={problem?.onField ? true : undefined}
                    aria-describedby={problem || note ? `${id}-note` : undefined}
                    className={`row-editor-input h-8 min-w-0 flex-1 bg-transparent text-field font-semibold text-ink placeholder:text-muted ${color ? '' : 'pl-1.5'}`}
                />
                {isTouchRename && (
                    <button type="button" onClick={onCancel} aria-label="Cancel" className="mr-0.5 grid size-11 flex-none place-items-center rounded-toggle text-ink-2">
                        <Icon name="close" size="text" />
                    </button>
                )}
                {/* 44px to a finger, as it looks to a mouse. */}
                <Button type="submit" size="icon" className="pointer-coarse:relative pointer-coarse:before:absolute pointer-coarse:before:-inset-2" aria-label={isSaving ? busyLabel : submitLabel} title={`${submitLabel} (Enter)`} aria-disabled={isSaving || undefined} aria-busy={isSaving || undefined}>
                    <Icon name={isSaving ? 'loading' : 'mark-read'} size="inline" className={isSaving ? 'motion-safe:animate-spin' : undefined} />
                </Button>
            </div>
            {problem ? (
                <p
                    id={`${id}-note`}
                    className={`${NOTE} flex items-start gap-1.5 bg-workspace font-semibold text-pretty text-error ${isInPlace ? `${IN_PLACE_NOTE} border-error` : 'left-2.5'}`}
                >
                    <Icon name={problem.onField ? 'error' : 'cloud-off'} size="inline" className="mt-0.5" />
                    {problem.message}
                </p>
            ) : note && (
                <p id={`${id}-note`} className={`${NOTE} truncate text-ink-2 ${isInPlace ? `${IN_PLACE_NOTE} border-ink bg-workspace` : 'left-2.5'}`}>
                    {note}
                </p>
            )}
            <p role="status" className="sr-only">
                {announcement}
            </p>
        </form>
    );
}
