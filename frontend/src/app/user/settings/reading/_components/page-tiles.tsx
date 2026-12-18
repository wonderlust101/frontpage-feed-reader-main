// A Display setting's choices as little pages: a preview drawn with the real tokens over a label band that takes the
// Lemon to the tile's foot when chosen. Device says what it means now. Sized in em; rows (preview left) below 19em.

import { useId, type ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';
import { CHOICE, CHOICE_INPUT, SEGMENT_ON } from '@/components/ui/segments';
import { READING_SETTINGS } from '@/features/preferences/reader-preferences';
import { choicesOf, isChoiceOf, type ReadingValues } from '@/features/preferences/reading-settings';
import { useMediaQuery } from '@/lib/hooks/use-media-query';
import { DEVICE_REDUCES_MOTION } from '@/lib/preferences/reduced-motion';

type DisplaySetting = 'theme' | 'contrast' | 'motion';

interface PageTilesProps<Setting extends DisplaySetting> {
    setting: Setting;
    value: ReadingValues[Setting];
    onChange: (value: ReadingValues[Setting]) => void;
}

const COLUMNS: Record<DisplaySetting, string> = {
    theme: 'grid-cols-[repeat(3,minmax(0,9.5em))]',
    contrast: 'grid-cols-[repeat(3,minmax(0,9.5em))]',
    motion: 'grid-cols-[repeat(2,minmax(0,9.5em))]',
};

const PAGE = 'page-preview grid aspect-[16/10] w-full overflow-hidden rounded-tag border-[1.5px] border-ink';

export function PageTiles<Setting extends DisplaySetting>({ setting, value, onChange }: PageTilesProps<Setting>) {
    const name = useId();
    const isDeviceDark = useMediaQuery('(prefers-color-scheme: dark)', false);
    const asksMoreContrast = useMediaQuery('(prefers-contrast: more)', false);
    const reducesMotion = useMediaQuery(DEVICE_REDUCES_MOTION, false);
    const notes: Record<DisplaySetting, Partial<Record<string, string>>> = {
        theme: { auto: `Now ${isDeviceDark ? 'dark' : 'light'}` },
        contrast: {
            auto: `Now ${asksMoreContrast ? 'high' : 'standard'}`,
            standard: asksMoreContrast ? 'Your device asks for more contrast; Standard turns that off here.' : undefined,
        },
        motion: { auto: `Now ${reducesMotion ? 'reduced' : 'full'} motion` },
    };

    return (
        <fieldset className={`grid gap-2 ${COLUMNS[setting]} @max-[19em]/display:grid-cols-[minmax(0,1fr)]`}>
            <legend className="sr-only">{READING_SETTINGS[setting].fullName}</legend>
            {choicesOf(setting).map((option) => {
                const isOn = value === option.value;
                const note = notes[setting][option.value];

                return (
                    <label
                        key={option.value}
                        className={`${CHOICE} page-tile grid min-w-0 grid-rows-[auto_1fr] justify-items-start gap-1.5 rounded-control bg-workspace p-[0.45rem] pb-[0.55rem] text-start text-meta font-bold text-ink @max-[19em]/display:grid-cols-[4.5em_minmax(0,1fr)] @max-[19em]/display:grid-rows-1 @max-[19em]/display:items-center @max-[19em]/display:gap-x-[0.7rem] @max-[19em]/display:justify-items-stretch ${isOn ? 'border-ink' : 'border-control-edge hover:border-ink'}`}
                    >
                        <input type="radio" name={name} value={option.value} checked={isOn} onChange={() => isChoiceOf(setting, option.value) && onChange(option.value)} className={CHOICE_INPUT} />
                        {preview(setting, option.value)}
                        <span
                            className={`page-tile-band -mx-[0.45rem] -mb-[0.55rem] grid content-start gap-0.5 self-stretch justify-self-stretch rounded-b-[calc(var(--radius-control)-2px)] px-[0.45rem] pt-[0.35rem] pb-2 @max-[19em]/display:my-[-0.45rem] @max-[19em]/display:mr-[-0.45rem] @max-[19em]/display:mb-[-0.55rem] @max-[19em]/display:ml-0 @max-[19em]/display:content-center @max-[19em]/display:rounded-l-none @max-[19em]/display:rounded-r-[calc(var(--radius-control)-2px)] @max-[19em]/display:px-[0.6rem] @max-[19em]/display:py-2 ${isOn ? `${SEGMENT_ON} font-extrabold` : ''}`}
                        >
                            <span className="flex min-w-0 flex-wrap items-center gap-x-1">
                                {option.label}
                                {isOn && <Icon name="mark-read" size="inline" className="size-[1em]" />}
                                {option.value === 'auto' && <span className={`font-medium ${isOn ? '' : 'text-ink-2'}`}> (Default)</span>}
                            </span>
                            {note && <span className={`block font-medium ${isOn ? '' : 'text-ink-2'}`}>{note}</span>}
                        </span>
                    </label>
                );
            })}
        </fieldset>
    );
}

// Each choice's picture: Theme in its own theme's tokens; Contrast in the current theme (ink-2 lines, or ink lines and a
// heavy edge for High); Motion as a tilted card with speed lines, or with a fade where it would have moved.
function preview(setting: DisplaySetting, value: string): ReactNode {
    if (setting === 'theme') {
        if (value === 'auto') {
            return (
                <span aria-hidden="true" className={`${PAGE} grid-cols-2`}>
                    <Lines scope="light" />
                    <Lines scope="dark" />
                </span>
            );
        }

        return (
            <span aria-hidden="true" className={PAGE}>
                <Lines scope={value === 'dark' ? 'dark' : 'light'} />
            </span>
        );
    }

    if (setting === 'contrast') {
        if (value === 'auto') {
            return (
                <span aria-hidden="true" className={`${PAGE} grid-cols-2`}>
                    <Lines />
                    <Lines tone="high" className="border-l-[1.5px] border-dashed border-ink-2" />
                </span>
            );
        }

        return (
            <span aria-hidden="true" className={`${PAGE} ${value === 'more' ? 'border-[3px]' : ''}`}>
                <Lines tone={value === 'more' ? 'high' : 'standard'} />
            </span>
        );
    }

    return (
        <span aria-hidden="true" className={`${PAGE} place-items-center bg-panel`}>
            {value === 'auto' ? (
                <span className="col-start-1 row-start-1 ml-[12%] grid gap-[0.2rem] self-center justify-self-start">
                    <span className="block h-[0.14rem] w-[1.1rem] rounded-full bg-ink" />
                    <span className="ml-[0.4rem] block h-[0.14rem] w-[0.7rem] rounded-full bg-ink" />
                    <span className="block h-[0.14rem] w-[1.1rem] rounded-full bg-ink" />
                </span>
            ) : (
                <span className="col-start-1 row-start-1 block h-1/2 w-[44%] translate-x-[-14%] translate-y-[8%] -rotate-6 rounded-[calc(var(--radius-tag)-2px)] border-[1.5px] border-ink opacity-30" />
            )}
            <span className="col-start-1 row-start-1 block h-1/2 w-[44%] -rotate-6 rounded-[calc(var(--radius-tag)-2px)] border-[1.5px] border-ink bg-workspace" />
        </span>
    );
}

interface LinesProps {
    scope?: 'light' | 'dark';
    // 'high': every line in ink, as the High contrast draws grey text.
    tone?: 'standard' | 'high';
    className?: string;
}

// Three lines of a page: a heading in ink over two lines of text.
function Lines({ scope, tone = 'standard', className = '' }: LinesProps) {
    const text = tone === 'high' ? 'bg-ink' : 'bg-ink-2';

    return (
        <span data-theme-scope={scope} className={`grid content-start gap-[0.22rem] bg-workspace px-[0.4rem] py-[0.35rem] text-ink ${className}`}>
            <span className="block h-[0.3rem] w-3/5 rounded-full bg-ink" />
            <span className={`block h-[0.22rem] rounded-full ${text}`} />
            <span className={`block h-[0.22rem] w-4/5 rounded-full ${text}`} />
        </span>
    );
}
