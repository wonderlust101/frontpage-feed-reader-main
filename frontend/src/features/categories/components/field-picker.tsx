// Native radios, so Tab enters on the chosen swatch and the arrow keys move and choose.

import { CheckMark } from '@/components/ui/check-mark';
import { PICKABLE_FIELDS, type FieldId } from '../fields';

type FieldPickerProps = {
    name: string;
    legend: string;
    value: FieldId;
    onChange: (fieldId: FieldId) => void;
    // "labelled": a 3 × 3 grid with each colour's name beside its swatch (the category colour popover). Otherwise
    // swatches alone, in rows of five, with the name as a tooltip and the radio's label.
    variant?: 'swatches' | 'labelled';
    disabled?: boolean;
};

const SWATCH_GRID = 'grid grid-cols-[repeat(5,2.75rem)] gap-0.5';

// `name` must be unique on the page.
export function FieldPicker({ name, legend, value, onChange, variant = 'swatches', disabled = false }: FieldPickerProps) {
    const isLabelled = variant === 'labelled';

    return (
        <fieldset disabled={disabled} className="min-w-0">
            <legend className="sr-only">Color for {legend}</legend>
            <div className={isLabelled ? 'grid grid-cols-[repeat(3,minmax(max-content,1fr))] gap-1' : SWATCH_GRID}>
                {PICKABLE_FIELDS.map((field) => (
                    <label
                        key={field.id}
                        title={isLabelled ? undefined : field.name}
                        className={isLabelled ? 'field-choice' : 'field-swatch'}
                        data-field={field.id}
                        style={{ '--swatch-field': field.color }}
                    >
                        <input
                            type="radio"
                            name={name}
                            value={field.id}
                            checked={value === field.id}
                            onChange={() => onChange(field.id)}
                            aria-label={isLabelled ? undefined : field.name}
                            className="sr-only"
                        />
                        <span className="field-swatch-dot" aria-hidden="true">
                            <CheckMark width="14" height="14" />
                        </span>
                        {isLabelled && field.name}
                    </label>
                ))}
            </div>
        </fieldset>
    );
}
