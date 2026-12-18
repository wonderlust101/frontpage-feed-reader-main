'use client';

// The Reading page: the header, then the settings (Typography, Appearance, Article lists and the reset) beside a sticky
// reading preview, or under it in one column. Every change applies at once and says so (Saved).

import type { ReactNode } from 'react';
import { useReadingSettings } from '@/features/preferences/hooks/use-reading-settings';
import { READING_SETTINGS, type ReadingSettingKey } from '@/features/preferences/reader-preferences';
import { choiceLabel, type ReadingValues } from '@/features/preferences/reading-settings';
import { useSavedFeedback } from '../../_hooks/use-saved-feedback';
import { AppearanceSettings } from './appearance-settings';
import { ChoiceSegments } from '@/features/preferences/components/choice-segments';
import { ReadingHeader } from './reading-header';
import { ResetRow } from './reset-row';
import { SampleArticle } from './sample-article';
import { SettingLine } from './setting-line';
import { SizeStepper } from '@/features/preferences/components/size-stepper';
import { TypefaceLine } from './typeface-line';

export function ReadingSettings() {
    const { values, setAll, set } = useReadingSettings();
    const saved = useSavedFeedback();

    // A change can reflow the page above the control (a larger size, the columns folding into one at 200%), so the
    // focused control is put back where it was, then into view if it grew past an edge: the reader never loses sight of it.
    function change<Key extends ReadingSettingKey>(key: Key, value: ReadingValues[Key]) {
        const focused = document.activeElement;
        const before = focused?.getBoundingClientRect().top;

        set(key, value);
        saved.say(`${READING_SETTINGS[key].fullName}: ${choiceLabel(key, value)}.`);

        if (focused && before !== undefined)
            requestAnimationFrame(() => {
                const by = focused.getBoundingClientRect().top - before;

                if (Math.abs(by) > 1)
                    window.scrollBy({ top: by, behavior: 'auto' });

                const { top, bottom } = focused.getBoundingClientRect();

                if (top < 0 || bottom > window.innerHeight)
                    focused.scrollIntoView({ block: 'nearest' });
            });
    }

    return (
        <div data-reading-page className="reading-page">
            <ReadingHeader isSavedShown={saved.isShown} isBlocked={saved.isBlocked} />

            <div className="reading-layout">
                <SampleArticle length={values.length} />

                <div className="reading-settings">
                    <SettingsSection id="reading-typography" title="Typography">
                        <SettingLine name={READING_SETTINGS.size.fullName} help="Sets the size of article text. The app around it grows too.">
                            {(ids) => <SizeStepper value={values.size} onChange={(value) => change('size', value)} ids={ids} isSaidElsewhere />}
                        </SettingLine>
                        <TypefaceLine value={values.face} onChange={(value) => change('face', value)} />
                        <SettingLine name={READING_SETTINGS.spacing.fullName} help="The room between lines of article text.">
                            {(ids) => <ChoiceSegments setting="spacing" value={values.spacing} onChange={(value) => change('spacing', value)} ids={ids} />}
                        </SettingLine>
                        <SettingLine name={READING_SETTINGS.length.fullName} help="How wide a line of article text runs before it wraps.">
                            {(ids) => <ChoiceSegments setting="length" value={values.length} onChange={(value) => change('length', value)} ids={ids} />}
                        </SettingLine>
                    </SettingsSection>

                    <SettingsSection id="reading-appearance" title="Appearance">
                        <AppearanceSettings values={values} onChange={change} />
                    </SettingsSection>

                    <SettingsSection id="reading-lists" title="Article lists">
                        <SettingLine name={READING_SETTINGS.room.fullName} help="How much space sits around each article in your lists.">
                            {(ids) => <ChoiceSegments setting="room" value={values.room} onChange={(value) => change('room', value)} ids={ids} />}
                        </SettingLine>
                    </SettingsSection>

                    <ResetRow values={values} setAll={setAll} />
                </div>
            </div>
        </div>
    );
}

// A major section: ruled from the one before it, its heading, then its settings spaced apart with no rules between them.
function SettingsSection({ id, title, children }: { id: string; title: string; children: ReactNode }) {
    return (
        <section aria-labelledby={id} className="not-first:mt-10 not-first:rule-t not-first:pt-8">
            <h2 id={id} className="type-title font-bold tracking-[-0.02em]">
                {title}
            </h2>
            <div className="mt-5 grid gap-7">{children}</div>
        </section>
    );
}
