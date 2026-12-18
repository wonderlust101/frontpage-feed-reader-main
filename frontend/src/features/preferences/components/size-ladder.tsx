// Text size as a ladder of "A"s, each drawn at the size it sets. Every step keeps a line for "(Default)", so the As share a
// baseline; five across from 24em of panel, 3 + 2 below, 2 + 2 + 1 below 14em where "(Default)" outgrows a third.

import { useId } from 'react';
import { CHOICE, CHOICE_INPUT, CHOICE_OFF, CHOICE_ON } from '@/components/ui/segments';
import { READING_SETTINGS } from '../reader-preferences';
import type { ReadingValues } from '../reading-settings';

interface SizeLadderProps {
    value: ReadingValues['size'];
    onChange: (value: ReadingValues['size']) => void;
}

// Each "A" at its step's share of the label's size (in em, so it follows the reader's text size).
const GLYPH_SIZES: Record<ReadingValues['size'], string> = {
    90: 'text-[0.99em]',
    auto: 'text-[1.1em]',
    125: 'text-[1.375em]',
    150: 'text-[1.65em]',
    200: 'text-[2.2em]',
};

export function SizeLadder({ value, onChange }: SizeLadderProps) {
    const name = useId();

    return (
        <fieldset className="grid grid-cols-5 gap-1 @max-[24em]/panel:grid-cols-3 @max-[14em]/panel:grid-cols-2">
            <legend className="sr-only">{READING_SETTINGS.size.fullName}</legend>
            {READING_SETTINGS.size.options.map((option) => {
                const isOn = value === option.value;
                const isDefault = option.value === 'auto';

                return (
                    <label
                        key={option.value}
                        className={`${CHOICE} ${isOn ? CHOICE_ON : CHOICE_OFF} flex min-h-[4.6rem] flex-col items-center justify-end gap-0.5 rounded-toggle px-0.5 pt-1.5 pb-1.5 text-center last:@max-[24em]/panel:col-span-2`}
                    >
                        <input type="radio" name={name} value={option.value} checked={isOn} onChange={() => onChange(option.value)} className={CHOICE_INPUT} />
                        <span aria-hidden="true" className={`font-reading leading-none font-bold ${GLYPH_SIZES[option.value]}`}>
                            A
                        </span>
                        <span className="text-meta">
                            {option.label}
                            {/* Reserved on every step, so the As line up; only 100% shows and says it. */}
                            <span aria-hidden={isDefault ? undefined : true} className={`block font-medium ${isOn ? '' : 'text-ink-2'} ${isDefault ? '' : 'invisible'}`}>
                                {' '}
                                (Default)
                            </span>
                        </span>
                    </label>
                );
            })}
        </fieldset>
    );
}
