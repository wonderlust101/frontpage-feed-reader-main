// Typeface on the Reading page: the shared typeface Select, with the chosen face's line as its help, every line stacked
// in one cell so choosing never moves the page.

import { useId } from 'react';
import { FACES, TypefaceSelect } from '@/features/preferences/components/typeface-select';
import { READING_SETTINGS } from '@/features/preferences/reader-preferences';
import type { ReadingValues } from '@/features/preferences/reading-settings';
import { SettingLine } from './setting-line';

type Face = ReadingValues['face'];

interface TypefaceLineProps {
    value: Face;
    onChange: (value: Face) => void;
}

export function TypefaceLine({ value, onChange }: TypefaceLineProps) {
    const selectId = useId();
    const help = (
        <span className="grid">
            {READING_SETTINGS.face.options.map((option) => (
                <span key={option.value} aria-hidden={option.value === value ? undefined : true} className={`col-start-1 row-start-1 ${option.value === value ? '' : 'invisible'}`}>
                    {FACES[option.value].line}
                </span>
            ))}
        </span>
    );

    return (
        <SettingLine name={READING_SETTINGS.face.fullName} help={help}>
            {({ helpId }) => <TypefaceSelect id={selectId} value={value} onChange={onChange} describedBy={helpId} className="w-[15em] max-w-full" />}
        </SettingLine>
    );
}
