// Appearance: Theme as three little pages (the one place a picture says more than a word), Contrast and Motion as segments.
// Each help line ends with what Device means right now, read from the device's own preference.

import type { ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';
import { READING_SETTINGS } from '@/features/preferences/reader-preferences';
import { choicesOf, isChoiceOf, type ReadingValues } from '@/features/preferences/reading-settings';
import { useMediaQuery } from '@/lib/hooks/use-media-query';
import { DEVICE_REDUCES_MOTION } from '@/lib/preferences/reduced-motion';
import { ChoiceSegments, SEGMENT_FOCUS } from '@/features/preferences/components/choice-segments';
import { SettingLine, type LineIds } from './setting-line';

type AppearanceKey = 'theme' | 'contrast' | 'motion';

interface AppearanceSettingsProps {
    values: Pick<ReadingValues, AppearanceKey>;
    onChange: <Key extends AppearanceKey>(key: Key, value: ReadingValues[Key]) => void;
}

export function AppearanceSettings({ values, onChange }: AppearanceSettingsProps) {
    const isDeviceDark = useMediaQuery('(prefers-color-scheme: dark)', false);
    const asksMoreContrast = useMediaQuery('(prefers-contrast: more)', false);
    const reducesMotion = useMediaQuery(DEVICE_REDUCES_MOTION, false);

    return (
        <>
            <SettingLine name={READING_SETTINGS.theme.fullName} help={`Follows your device until you pick one. It’s set to ${isDeviceDark ? 'dark' : 'light'} right now.`} place="below">
                {(ids) => <ThemeCards value={values.theme} onChange={(value) => onChange('theme', value)} ids={ids} />}
            </SettingLine>
            <SettingLine
                name={READING_SETTINGS.contrast.fullName}
                help={
                    asksMoreContrast
                        ? 'High makes lines thicker and gray text darker. Your device is set to high right now. Pick Standard to turn that off here.'
                        : 'High makes lines thicker and gray text darker. Your device is set to standard right now.'
                }
            >
                {(ids) => <ChoiceSegments setting="contrast" value={values.contrast} onChange={(value) => onChange('contrast', value)} ids={ids} />}
            </SettingLine>
            <SettingLine
                name={READING_SETTINGS.motion.fullName}
                help={`Follows your device unless you pick Reduced. Reduced keeps the fades and tilts, but nothing slides or springs. There’s no Full: if your device asks for less motion, Frontpage always listens. Your device is set to ${reducesMotion ? 'reduced' : 'full'} motion right now.`}
            >
                {(ids) => <ChoiceSegments setting="motion" value={values.motion} onChange={(value) => onChange('motion', value)} ids={ids} />}
            </SettingLine>
        </>
    );
}

interface ThemeCardsProps {
    value: ReadingValues['theme'];
    onChange: (value: ReadingValues['theme']) => void;
    ids: LineIds;
}

// A chosen card takes Row picked (Settings' selected tint), a bold label and the Lemon check badge; the badge's place is
// kept on every card, so choosing moves nothing. The tint is faint in light, so the badge and weight carry the choice.
function ThemeCards({ value, onChange, ids }: ThemeCardsProps) {
    return (
        <div role="radiogroup" aria-labelledby={ids.labelId} aria-describedby={ids.helpId} className="grid max-w-[33em] grid-cols-3 gap-3 @max-[20em]/line:grid-cols-1">
            {choicesOf('theme').map((option) => {
                const isOn = value === option.value;

                return (
                    <label
                        key={option.value}
                        className={`theme-card relative grid cursor-pointer gap-2.5 rounded-control border-[1.5px] p-2 pb-2.5 text-ui @max-[20em]/line:grid-cols-[5em_minmax(0,1fr)] @max-[20em]/line:items-center ${SEGMENT_FOCUS} ${isOn ? 'row-picked border-ink bg-row-picked font-bold' : 'border-control-edge font-semibold hover:bg-ground-2'}`}
                    >
                        <input
                            type="radio"
                            name={ids.labelId}
                            value={option.value}
                            checked={isOn}
                            onChange={() => isChoiceOf('theme', option.value) && onChange(option.value)}
                            className="absolute inset-0 size-full cursor-pointer appearance-none opacity-0"
                        />
                        <ThemePage value={option.value} />
                        <span className="flex min-w-0 flex-wrap items-center justify-between gap-1.5 px-0.5">
                            {option.label}
                            <span aria-hidden="true" className={`grid size-[1.3em] flex-none place-items-center rounded-full bg-field-lemon text-on-field ${isOn ? '' : 'invisible'}`}>
                                <Icon name="mark-read" size="inline" className="size-[0.85em]" />
                            </span>
                        </span>
                    </label>
                );
            })}
        </div>
    );
}

// One page drawn in the theme's own tokens; Device is the light page with the dark one over its right half, so all three
// share the same lines.
function ThemePage({ value }: { value: string }): ReactNode {
    return (
        <span aria-hidden="true" className="page-preview grid aspect-[16/10] overflow-hidden rounded-tag border-(length:--rule-width) border-rule">
            <Lines scope={value === 'dark' ? 'dark' : 'light'} />
            {value === 'auto' && <Lines scope="dark" className="[clip-path:inset(0_0_0_50%)]" />}
        </span>
    );
}

// A heading in ink over two lines of text, the same in every theme.
function Lines({ scope, className = '' }: { scope: 'light' | 'dark'; className?: string }) {
    return (
        <span data-theme-scope={scope} className={`col-start-1 row-start-1 grid content-start gap-[0.3rem] bg-workspace p-[0.55rem] ${className}`}>
            <span className="block h-[0.32rem] w-3/5 rounded-full bg-ink" />
            <span className="block h-[0.22rem] rounded-full bg-ink-2" />
            <span className="block h-[0.22rem] w-4/5 rounded-full bg-ink-2" />
        </span>
    );
}
