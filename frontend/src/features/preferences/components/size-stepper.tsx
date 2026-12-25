// Text size as a small A, the size, and a large A: each A moves one step along the five sizes. At either end its button
// stays focusable but does nothing (aria-disabled), so focus never drops. The caller says the new size.

import { READING_SETTINGS } from '../reader-preferences';
import { choiceLabel, type ReadingValues } from '../reading-settings';
import type { ControlIds } from './choice-segments';

type Size = ReadingValues['size'];

interface SizeStepperProps {
    value: Size;
    onChange: (value: Size) => void;
    ids: ControlIds;
    // 'fill': the size takes the row's width between the As (the reader's popup).
    width?: 'fit' | 'fill';
    // The size is said as it changes (its <output> is a live region), unless the caller says it already (the Reading page).
    isSaidElsewhere?: boolean;
}

const SIZES: readonly Size[] = READING_SETTINGS.size.options.map((option) => option.value);

const STEP = 'reading-segment w-11 flex-none px-0 font-display font-bold aria-disabled:cursor-not-allowed aria-disabled:text-ink-2 not-aria-disabled:hover:bg-ground-2';

export function SizeStepper({ value, onChange, ids, width = 'fit', isSaidElsewhere = false }: SizeStepperProps) {
    const index = SIZES.indexOf(value);
    const smaller = SIZES[index - 1];
    const larger = SIZES[index + 1];

    return (
        <div role="group" aria-labelledby={ids.labelId} aria-describedby={ids.helpId} className={`reading-segments ${width === 'fill' ? 'w-full' : 'w-max'}`}>
            <button type="button" aria-label="Smaller Text" aria-disabled={!smaller || undefined} onClick={() => smaller && onChange(smaller)} className={STEP}>
                <span aria-hidden="true" className="text-[0.8em]">
                    A
                </span>
            </button>
            <output aria-labelledby={ids.labelId} aria-live={isSaidElsewhere ? 'off' : undefined} className="reading-segment min-w-[4.5em] flex-1 cursor-default tabular-nums">
                {choiceLabel('size', value)}
            </output>
            <button type="button" aria-label="Larger Text" aria-disabled={!larger || undefined} onClick={() => larger && onChange(larger)} className={STEP}>
                <span aria-hidden="true" className="text-[1.3em]">
                    A
                </span>
            </button>
        </div>
    );
}
