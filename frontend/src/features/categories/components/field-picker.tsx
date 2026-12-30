'use client';

// Native radios. In a menu, arrows move without saving and Enter, Space or any click saves, so reaching a colour doesn't
// save the ones on the way (WCAG 3.2.2); in a form (`saves="on-change"`) the checked swatch is the value.

import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { CheckMark } from '@/components/ui/check-mark';
import { PICKABLE_FIELDS, type FieldId } from '../fields';

interface FieldPickerProps {
    name: string;
    legend: string;
    value: FieldId;
    onChange: (fieldId: FieldId) => void;
    disabled?: boolean;
    // A menu saves on Enter, Space or a pick, so arrowing past colours saves none (WCAG 3.2.2); in a form the checked
    // swatch is simply the field's value.
    saves?: 'on-pick' | 'on-change';
    layout?: keyof typeof SWATCH_LAYOUTS;
}

// Rows of five in a menu; in a form, as many as the line holds (all nine from a tablet's width up).
const SWATCH_LAYOUTS = { grid: 'grid grid-cols-[repeat(5,2.75rem)] gap-0.5', wrap: 'flex flex-wrap gap-0.5' };

// `name` must be unique on the page.
// Swatches alone, in rows of five: a colour is picked by how it looks, so its name is only the radio's label (for a
// screen reader) and a tooltip.
export function FieldPicker({ name, legend, value, onChange, disabled = false, saves = 'on-pick', layout = 'grid' }: FieldPickerProps) {
    const hintId = useId();
    // The swatch the arrow keys have moved to, not yet saved.
    const [moved, setMoved] = useState<FieldId | null>(null);
    // An arrow key clicks the swatch it moves to, and that click only moves. Every other one saves (the swatch already chosen
    // too, which makes no change): a pointer's, and the bare click of voice control or a screen reader.
    const isArrowDown = useRef(false);
    const isMenu = saves === 'on-pick';
    const shown = moved ?? value;

    function save(fieldId: FieldId) {
        setMoved(null);
        onChange(fieldId);
    }

    function saveOnKey(event: KeyboardEvent<HTMLFieldSetElement>) {
        isArrowDown.current = event.key.startsWith('Arrow');

        if ((event.key !== 'Enter' && event.key !== ' ') || !(event.target instanceof HTMLInputElement))
            return;

        // Enter would otherwise submit a form around the grid (New category's).
        event.preventDefault();
        save(shown);
    }

    return (
        <fieldset
            disabled={disabled}
            aria-describedby={isMenu ? hintId : undefined}
            onKeyDown={saveOnKey}
            onKeyUp={() => (isArrowDown.current = false)}
            onPointerDown={() => (isArrowDown.current = false)}
            className="min-w-0"
        >
            <legend className="sr-only">Color for {legend}</legend>
            {isMenu && (
                <p id={hintId} className="sr-only">
                    Arrow keys choose a color; Enter saves it.
                </p>
            )}
            <div className={SWATCH_LAYOUTS[layout]}>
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
                            onChange={() => (isMenu ? isArrowDown.current && setMoved(field.id) : save(field.id))}
                            onClick={() => isMenu && !isArrowDown.current && save(field.id)}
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
