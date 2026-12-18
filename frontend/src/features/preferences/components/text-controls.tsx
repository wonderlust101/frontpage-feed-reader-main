// The four text settings at once, each its label over its control: the size stepper, the typeface select and the
// Line spacing and Line length segments. The reader's Aa popup holds them; the open article is their preview.

import { useId, type ReactNode } from 'react';
import { READING_SETTINGS } from '../reader-preferences';
import type { ReadingValues, TextSetting, TextValues } from '../reading-settings';
import { ChoiceSegments, type ControlIds } from './choice-segments';
import { SizeStepper } from './size-stepper';
import { TypefaceSelect } from './typeface-select';

interface TextControlsProps {
    values: TextValues;
    onChange: <Setting extends TextSetting>(setting: Setting, value: ReadingValues[Setting]) => void;
}

export function TextControls({ values, onChange }: TextControlsProps) {
    const id = useId();

    return (
        <div className="grid gap-4.5">
            <Control setting="size" id={id}>
                {(ids) => <SizeStepper value={values.size} onChange={(value) => onChange('size', value)} ids={ids} width="fill" />}
            </Control>
            <Control setting="face" id={id}>
                {() => <TypefaceSelect id={`${id}-face-select`} value={values.face} onChange={(value) => onChange('face', value)} />}
            </Control>
            <Control setting="spacing" id={id}>
                {(ids) => <ChoiceSegments setting="spacing" value={values.spacing} onChange={(value) => onChange('spacing', value)} ids={ids} />}
            </Control>
            <Control setting="length" id={id}>
                {(ids) => <ChoiceSegments setting="length" value={values.length} onChange={(value) => onChange('length', value)} ids={ids} withPictures />}
            </Control>
        </div>
    );
}

// The typeface's label is its select's own (sr-only there), so this one is only seen.
function Control({ setting, id, children }: { setting: TextSetting; id: string; children: (ids: ControlIds) => ReactNode }) {
    const labelId = `${id}-${setting}`;

    return (
        <div className="@container/line">
            <p id={labelId} aria-hidden={setting === 'face' || undefined} className="mb-1.5 text-meta font-bold">
                {READING_SETTINGS[setting].fullName}
            </p>
            {children({ labelId })}
        </div>
    );
}
