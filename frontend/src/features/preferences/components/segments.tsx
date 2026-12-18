// A setting's few choices side by side as equal segments, 44px tall, each its value over its "(Default)" line; they stack
// once there is no room: below 17em of a tuner panel, or 22em of a settings row.

import { useId } from 'react';
import { CHOICE, CHOICE_INPUT, CHOICE_OFF, CHOICE_ON } from '@/components/ui/segments';
import { READING_SETTINGS } from '../reader-preferences';
import { choicesOf, isChoiceOf, type ReadingValues } from '../reading-settings';

type SegmentSetting = 'spacing' | 'length' | 'room';

interface SegmentsProps<Setting extends SegmentSetting> {
    setting: Setting;
    value: ReadingValues[Setting];
    onChange: (value: ReadingValues[Setting]) => void;
}

export function Segments<Setting extends SegmentSetting>({ setting, value, onChange }: SegmentsProps<Setting>) {
    const name = useId();

    return (
        <fieldset className="grid auto-cols-fr grid-flow-col gap-1 @max-[17em]/panel:grid-flow-row @max-[22em]/row:grid-flow-row">
            <legend className="sr-only">{READING_SETTINGS[setting].fullName}</legend>
            {choicesOf(setting).map((option) => {
                const isOn = value === option.value;

                return (
                    <label
                        key={option.value}
                        className={`${CHOICE} ${isOn ? CHOICE_ON : CHOICE_OFF} flex min-h-11 flex-col items-center justify-center rounded-toggle px-2.5 py-1.5 text-center`}
                    >
                        <input type="radio" name={name} value={option.value} checked={isOn} onChange={() => isChoiceOf(setting, option.value) && onChange(option.value)} className={CHOICE_INPUT} />
                        {option.label}
                        {option.value === 'auto' && <span className={`block text-meta font-medium ${isOn ? '' : 'text-ink-2'}`}> (Default)</span>}
                    </label>
                );
            })}
        </fieldset>
    );
}
