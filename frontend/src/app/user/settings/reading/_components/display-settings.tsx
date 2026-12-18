// Display's three settings, each a row of little pages drawn with the real tokens: Theme, Contrast and Motion, stacked,
// or side by side from 84em of page (in em, so large text keeps them stacked) with their tiles on one line.

import type { ReactNode } from 'react';
import type { ReadingSettingKey } from '@/features/preferences/reader-preferences';
import type { ReadingValues } from '@/features/preferences/reading-settings';
import { PageTiles } from './page-tiles';

interface DisplaySettingsProps {
    values: ReadingValues;
    onChange: <Key extends ReadingSettingKey>(key: Key, value: ReadingValues[Key]) => void;
}

interface DisplayRowProps {
    name: string;
    help: string;
    children: ReactNode;
}

export function DisplaySettings({ values, onChange }: DisplaySettingsProps) {
    return (
        <div className="@container/displays">
            <div className="grid @min-[84em]/displays:grid-cols-3 @min-[84em]/displays:gap-x-10 @min-[84em]/displays:rule-b">
                <DisplayRow name="Theme" help="Follows your device unless you pick one.">
                    <PageTiles setting="theme" value={values.theme} onChange={(value) => onChange('theme', value)} />
                </DisplayRow>
                <DisplayRow name="Contrast" help="High makes lines heavier and grey text darker.">
                    <PageTiles setting="contrast" value={values.contrast} onChange={(value) => onChange('contrast', value)} />
                </DisplayRow>
                <DisplayRow
                    name="Motion"
                    help="Follows your device unless you pick Reduced. Reduced keeps fades and tilts; nothing slides or springs. There's no Full: when your device asks for less motion, Frontpage always listens."
                >
                    <PageTiles setting="motion" value={values.motion} onChange={(value) => onChange('motion', value)} />
                </DisplayRow>
            </div>
        </div>
    );
}

function DisplayRow({ name, help, children }: DisplayRowProps) {
    return (
        <div className="@container/display rule-b pt-4 pb-4.5 text-ui @min-[84em]/displays:flex @min-[84em]/displays:flex-col @min-[84em]/displays:border-b-0">
            <h3 className="font-bold">{name}</h3>
            <p className="mt-0.5 mb-2.5 max-w-(--measure) text-meta text-ink-2">{help}</p>
            <div className="mt-auto">{children}</div>
        </div>
    );
}
