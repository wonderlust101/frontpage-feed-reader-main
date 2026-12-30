// The picked moods as one strip of paper with the sheet's own tear lines between them: a tab list whose open piece is torn loose and
// lies flat in its mood's color. On phones the sheet also ends with the next mood.

import type { MOODS, MoodId } from '@frontpage/shared/catalogue';
import type { KeyboardEvent, MouseEvent } from 'react';
import { Icon } from '@/components/ui/icon';
import { feedCount } from '../feed-count';
import { MoodSticker } from './mood-sticker';
import './mood-strip.css';

export type Mood = (typeof MOODS)[number];

interface MoodStripProps {
    moods: Mood[];
    openMood: MoodId;
    // How many of a mood's feeds are on.
    countOf: (mood: Mood) => number;
    onOpen: (mood: Mood, event: MouseEvent | KeyboardEvent) => void;
}

export const tabId = (mood: MoodId) => `welcome-mood-${mood}`;

export const panelId = (mood: MoodId) => `welcome-feeds-${mood}`;

export function MoodStrip({ moods, openMood, countOf, onOpen }: MoodStripProps) {
    function move(event: KeyboardEvent) {
        // With Alt, Ctrl or ⌘ the arrows are the browser's (Alt+← is Back).
        if (event.altKey || event.ctrlKey || event.metaKey)
            return;

        const at = moods.findIndex((mood) => mood.id === openMood);
        const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: -1 }[event.key];
        const mood = to === undefined ? undefined : moods.at(to % moods.length);

        if (!mood)
            return;

        event.preventDefault();
        onOpen(mood, event);
        document.getElementById(tabId(mood.id))?.focus();
    }

    return (
        <div role="tablist" aria-label="Your moods" data-moods={moods.length} className="mood-strip" onKeyDown={move}>
            {moods.map((mood) => {
                const count = countOf(mood);

                return (
                    <button
                        key={mood.id}
                        type="button"
                        role="tab"
                        id={tabId(mood.id)}
                        aria-selected={mood.id === openMood}
                        aria-controls={panelId(mood.id)}
                        tabIndex={mood.id === openMood ? 0 : -1}
                        data-none={count === 0 || undefined}
                        onClick={(event) => onOpen(mood, event)}
                        className="mood-tab"
                        style={{ '--mood': `var(--color-field-${mood.color})` }}
                    >
                        <MoodSticker mood={mood.id} flies />
                        <span className="mood-tab-name">{mood.name}</span>
                        <span className="sr-only">{feedCount(count)} picked</span>
                        <span aria-hidden="true" className="mood-tab-count">{count}</span>
                    </button>
                );
            })}
        </div>
    );
}

// The sheet's last strip, where the thumb is after a long sheet. Phones only.
export function NextMood({ mood, onOpen }: { mood: Mood; onOpen: (mood: Mood, event: MouseEvent) => void }) {
    return (
        <button type="button" onClick={(event) => onOpen(mood, event)} className="next-mood" style={{ '--mood': `var(--color-field-${mood.color})` }}>
            <MoodSticker mood={mood.id} />
            <span className="sr-only">Next: </span>
            <span className="next-mood-name">{mood.name}</span>
            <Icon name="forward" />
        </button>
    );
}
