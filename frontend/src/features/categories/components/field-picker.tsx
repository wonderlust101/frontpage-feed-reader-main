'use client';

// Native radios, so Tab enters on the chosen swatch. The arrow keys move the choice without saving it, and Enter or
// Space saves it, as a click or a tap does at once: reaching a colour five swatches away doesn't save the four on the way
// (WCAG 3.2.2), and a menu that closes on a pick doesn't close on the first arrow.

import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { CheckMark } from '@/components/ui/check-mark';
import { PICKABLE_FIELDS, type FieldId } from '../fields';

interface FieldPickerProps {
    name: string;
    legend: string;
    value: FieldId;
    onChange: (fieldId: FieldId) => void;
    disabled?: boolean;
}

const SWATCH_GRID = 'grid grid-cols-[repeat(5,2.75rem)] gap-0.5';

// `name` must be unique on the page.
// Swatches alone, in rows of five: a colour is picked by how it looks, so its name is only the radio's label (for a
// screen reader) and a tooltip.
export function FieldPicker({ name, legend, value, onChange, disabled = false }: FieldPickerProps) {
    const hintId = useId();
    // The swatch the arrow keys have moved to, not yet saved.
    const [moved, setMoved] = useState<FieldId | null>(null);
    // A press with a pointer saves the swatch it lands on (the one already chosen too, which makes no change); a change
    // from the arrow keys only moves.
    const isPointer = useRef(false);
    const shown = moved ?? value;

    function save(fieldId: FieldId) {
        setMoved(null);
        onChange(fieldId);
    }

    function saveOnKey(event: KeyboardEvent<HTMLFieldSetElement>) {
        isPointer.current = false;

        if ((event.key !== 'Enter' && event.key !== ' ') || !(event.target instanceof HTMLInputElement))
            return;

        // Enter would otherwise submit a form around the grid (New category's).
        event.preventDefault();
        save(shown);
    }

    return (
        <fieldset disabled={disabled} aria-describedby={hintId} onKeyDown={saveOnKey} onPointerDown={() => (isPointer.current = true)} className="min-w-0">
            <legend className="sr-only">Color for {legend}</legend>
            <p id={hintId} className="sr-only">
                Arrow keys choose a color; Enter saves it.
            </p>
            <div className={SWATCH_GRID}>
                {PICKABLE_FIELDS.map((field) => (
                    <label
                        key={field.id}
                        title={field.name}
                        className="field-swatch"
                        data-field={field.id}
                        style={{ '--swatch-field': field.color }}
                    >
                        <input
                            type="radio"
                            name={name}
                            value={field.id}
                            checked={shown === field.id}
                            onChange={() => !isPointer.current && setMoved(field.id)}
                            onClick={() => isPointer.current && save(field.id)}
                            aria-label={field.name}
                            className="sr-only"
                        />
                        <span className="field-swatch-dot" aria-hidden="true">
                            <CheckMark width="14" height="14" />
                        </span>
                    </label>
                ))}
            </div>
        </fieldset>
    );
}
