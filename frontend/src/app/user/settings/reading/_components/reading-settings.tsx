'use client';

// The Reading page: the header and its live line, then Text (a sample beside the tuner), Display, Lists and the reset.
// Every change applies at once and says so (Saved); the open Text setting lives here, since Length widens the sample.

import { useState } from 'react';
import { Segments } from '@/features/preferences/components/segments';
import { TextTuner } from '@/features/preferences/components/text-tuner';
import { useReadingSettings } from '@/features/preferences/hooks/use-reading-settings';
import { READING_SETTINGS, type ReadingSettingKey } from '@/features/preferences/reader-preferences';
import { choiceLabel, type ReadingValues, type TextSetting, type TextValues } from '@/features/preferences/reading-settings';
import { SettingRow } from '../../_components/setting-row';
import { useSavedFeedback } from '../../_hooks/use-saved-feedback';
import { DisplaySettings } from './display-settings';
import { ReadingHeader } from './reading-header';
import { ResetRow } from './reset-row';
import { SampleArticle } from './sample-article';

const SECTION_HEADING = 'mt-10 rule-b pb-2 type-title font-bold tracking-[-0.02em]';

export function ReadingSettings() {
    const [open, setOpen] = useState<TextSetting>('size');
    const { values, setAll, set } = useReadingSettings();
    const saved = useSavedFeedback();
    const textValues: TextValues = { size: values.size, face: values.face, spacing: values.spacing, length: values.length };
    const isLengthOpen = open === 'length';

    function change<Key extends ReadingSettingKey>(key: Key, value: ReadingValues[Key]) {
        set(key, value);
        saved.say(`${READING_SETTINGS[key].name}: ${choiceLabel(key, value)}.`);
    }

    return (
        <div data-reading-page>
            <ReadingHeader values={values} isSavedShown={saved.isShown} isBlocked={saved.isBlocked} />

            <section aria-labelledby="reading-text" data-length-open={isLengthOpen || undefined} className="reading-text">
                <h2 id="reading-text" className={SECTION_HEADING}>
                    Text
                </h2>
                <div className="reading-text-grid">
                    <SampleArticle length={values.length} isLengthOpen={isLengthOpen} />
                    <TextTuner open={open} onOpenChange={setOpen} layout="fit" values={textValues} onChange={change} />
                </div>
            </section>

            <section aria-labelledby="reading-display">
                <h2 id="reading-display" className={SECTION_HEADING}>
                    Display
                </h2>
                <DisplaySettings values={values} onChange={change} />
            </section>

            <section aria-labelledby="reading-lists">
                <h2 id="reading-lists" className={SECTION_HEADING}>
                    Lists
                </h2>
                <SettingRow name={READING_SETTINGS.room.name} help="How much space sits around each article in your lists.">
                    <Segments setting="room" value={values.room} onChange={(value) => change('room', value)} />
                </SettingRow>
            </section>

            <ResetRow values={values} setAll={setAll} isBlocked={saved.isBlocked} />
        </div>
    );
}
