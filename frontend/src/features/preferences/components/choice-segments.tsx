// A reading setting's few choices as the app's segmented control, as radios: the arrow keys move and choose, and the on
// segment wears the app's one on-state (SEGMENT_ON). The equal segments stack once their row (@container/line) is too narrow.

import { SEGMENT_OFF, SEGMENT_ON } from '@/components/ui/segments';
import { choicesOf, isChoiceOf, type ReadingValues } from '../reading-settings';

type SegmentSetting = 'spacing' | 'length' | 'contrast' | 'motion' | 'room';

// The ids of what names a control (its visible label) and, where there is one, describes it.
export interface ControlIds {
    labelId: string;
    helpId?: string;
}

interface ChoiceSegmentsProps<Setting extends SegmentSetting> {
    setting: Setting;
    value: ReadingValues[Setting];
    onChange: (value: ReadingValues[Setting]) => void;
    ids: ControlIds;
    // Line length only: each choice over a little column of lines as wide as it sets them.
    withPictures?: boolean;
}

// The app's focus ring (the Two-Tone outline and halo), drawn by the segment for its covering radio.
export const SEGMENT_FOCUS =
    'has-[:focus-visible]:z-10 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-3 has-[:focus-visible]:outline-(color:--color-focus) has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-(color:--color-focus-halo)';

// The room three equal segments need, by the setting's longest label: Normal, Standard, Comfortable (components.css).
const FIT: Record<SegmentSetting, 'short' | 'mid' | 'long'> = { spacing: 'short', motion: 'short', length: 'mid', contrast: 'mid', room: 'long' };

// Each length's lines as a share of the picture's width.
const LINE_WIDTHS: Partial<Record<string, string>> = { narrow: 'w-[50%]', auto: 'w-[75%]', wide: 'w-full' };

export function ChoiceSegments<Setting extends SegmentSetting>({ setting, value, onChange, ids, withPictures = false }: ChoiceSegmentsProps<Setting>) {
    return (
        <div role="radiogroup" aria-labelledby={ids.labelId} aria-describedby={ids.helpId} data-fit={FIT[setting]} className="reading-segments">
            {choicesOf(setting).map((option) => {
                const isOn = value === option.value;
                const lines = withPictures ? LINE_WIDTHS[option.value] : undefined;

                return (
                    <label key={option.value} className={`reading-segment ${lines ? 'flex-col gap-1.5 py-2' : ''} ${SEGMENT_FOCUS} ${isOn ? SEGMENT_ON : SEGMENT_OFF}`}>
                        <input
                            type="radio"
                            name={ids.labelId}
                            value={option.value}
                            checked={isOn}
                            onChange={() => isChoiceOf(setting, option.value) && onChange(option.value)}
                            className="absolute inset-0 size-full cursor-pointer appearance-none opacity-0"
                        />
                        {lines && (
                            <span aria-hidden="true" className="grid w-[2.2em] gap-[0.22em]">
                                {[0, 1, 2].map((line) => (
                                    <span key={line} className={`block h-[0.13em] rounded-full bg-current ${lines}`} />
                                ))}
                            </span>
                        )}
                        {option.label}
                    </label>
                );
            })}
        </div>
    );
}
