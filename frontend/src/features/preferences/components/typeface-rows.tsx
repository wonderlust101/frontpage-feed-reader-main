// The typefaces as specimen rows, each set in its own face. A face that failed to load shows in Onest, with a warning and
// Try again after the rows; below 12em of panel the specimen "Aa" sits above the name.

import { useId } from 'react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { CHOICE, CHOICE_INPUT, CHOICE_OFF, CHOICE_ON } from '@/components/ui/segments';
import { useFaceStatus } from '../hooks/use-face-status';
import { READING_SETTINGS } from '../reader-preferences';
import { choiceLabel, type ReadingValues } from '../reading-settings';

type Face = ReadingValues['face'];

interface TypefaceRowsProps {
    value: Face;
    onChange: (value: Face) => void;
}

const FACES: Record<Face, { family: string; line: string }> = {
    auto: { family: 'font-(family-name:--font-onest)', line: 'The house face. Even and calm.' },
    atkinson: { family: 'font-(family-name:--font-atkinson)', line: 'Built for low vision: every letter shape stands apart.' },
    lexend: { family: 'font-(family-name:--font-lexend)', line: 'Wide and open. Some readers with dyslexia find it steadier.' },
};

export function TypefaceRows({ value, onChange }: TypefaceRowsProps) {
    const name = useId();
    const { isFailed, retry } = useFaceStatus(value);

    return (
        <>
            <fieldset className="grid gap-2">
                <legend className="sr-only">{READING_SETTINGS.face.fullName}</legend>
                {READING_SETTINGS.face.options.map((option) => {
                    const isOn = value === option.value;
                    const family = isOn && isFailed ? FACES.auto.family : FACES[option.value].family;

                    return (
                        <label
                            key={option.value}
                            className={`${CHOICE} ${isOn ? CHOICE_ON : CHOICE_OFF} grid min-h-13 w-full grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-0.5 rounded-control px-3 py-2 text-start ${family} @max-[12em]/panel:grid-cols-[minmax(0,1fr)]`}
                        >
                            <input
                                type="radio"
                                name={name}
                                value={option.value}
                                checked={isOn}
                                onChange={() => onChange(option.value)}
                                aria-describedby={`${name}-${option.value}`}
                                className={CHOICE_INPUT}
                            />
                            <span aria-hidden="true" className="row-span-2 text-[1.9em] leading-none font-semibold @max-[12em]/panel:row-span-1">
                                Aa
                            </span>
                            <span className="flex flex-wrap items-center gap-x-1.5 font-bold">
                                {option.label}
                                {isOn && <Icon name="mark-read" size="inline" className="size-[1em]" />}
                                {option.value === 'auto' && <span className={`font-medium ${isOn ? '' : 'text-ink-2'}`}> (Default)</span>}
                            </span>
                            {/* Its description, not part of its name: the name stays "Onest (Default)". */}
                            <span id={`${name}-${option.value}`} aria-hidden="true" className={`block text-meta leading-[1.35] font-medium ${isOn ? '' : 'text-ink-2'}`}>
                                {FACES[option.value].line}
                            </span>
                        </label>
                    );
                })}
            </fieldset>
            {isFailed && (
                <div className="mt-2.5 grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-2 gap-y-1.5 text-meta text-warning">
                    <Icon name="failing" size="text" className="mt-[0.15em]" />
                    <p>Couldn&apos;t load {choiceLabel('face', value)}. The sample and articles show in Onest until it loads.</p>
                    <Button onClick={retry} className="col-start-2 justify-self-start">
                        Try again
                    </Button>
                </div>
            )}
        </>
    );
}
