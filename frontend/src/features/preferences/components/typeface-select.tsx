// The typefaces as the house Select (phones keep their own picker), the chosen face shown in itself and each option in
// its own where the browser draws options. A face that failed to load shows in Onest, with a quiet warning.

import { QuietBar, QuietRetryButton } from '@/components/feedback/quiet-bar';
import { Select } from '@/components/ui/select';
import { useFaceStatus } from '../hooks/use-face-status';
import { READING_SETTINGS } from '../reader-preferences';
import { choiceLabel, isChoiceOf, type ReadingValues } from '../reading-settings';

type Face = ReadingValues['face'];

interface TypefaceSelectProps {
    id: string;
    value: Face;
    onChange: (value: Face) => void;
    describedBy?: string;
    className?: string;
}

export const FACES: Record<Face, { family: string; line: string }> = {
    auto: { family: 'font-(family-name:--font-onest)', line: 'Frontpage’s usual font. Even and calm.' },
    atkinson: { family: 'font-(family-name:--font-atkinson)', line: 'Built for low vision: every letter shape stands apart.' },
    lexend: { family: 'font-(family-name:--font-lexend)', line: 'Wide and open. Some readers with dyslexia find it steadier.' },
};

export function TypefaceSelect({ id, value, onChange, describedBy, className = '' }: TypefaceSelectProps) {
    const { isFailed, retry } = useFaceStatus(value);

    return (
        <div>
            <Select
                id={id}
                label={READING_SETTINGS.face.fullName}
                value={value}
                onChange={(event) => isChoiceOf('face', event.target.value) && onChange(event.target.value)}
                aria-describedby={describedBy}
                className={`${isFailed ? FACES.auto.family : FACES[value].family} [&_select]:h-11 [&_select]:text-ui [&_select]:font-semibold [&>label]:sr-only ${className}`}
            >
                {READING_SETTINGS.face.options.map((option) => (
                    <option key={option.value} value={option.value} className={FACES[option.value].family}>
                        {option.label}
                    </option>
                ))}
            </Select>
            {isFailed && (
                <QuietBar icon="font" title={`${choiceLabel('face', value)} didn’t load.`} action={<QuietRetryButton label="Try Again" busyLabel="Trying…" onPress={retry} />} className="mt-3">
                    Onest is filling in for now.
                </QuietBar>
            )}
        </div>
    );
}
