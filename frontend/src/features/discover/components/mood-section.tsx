// A mood on Discover: its sticker and name, the line that opens it, then what belongs to it.

import type { MOODS, MoodId } from '@frontpage/shared/catalogue';
import type { ReactNode } from 'react';
import { MOOD_ICONS } from '@/components/ui/catalogue-icons';

type Mood = (typeof MOODS)[number];

const OPENING_LINES: Record<MoodId, string> = {
    'feed-me': 'Dinner ideas, and what dinner does to you.',
    'teach-me': 'End the day a little smarter.',
    'pretty-things': 'Nice to look at, no homework.',
    'have-fun': 'Games, goals and gossip.',
    'catch-me-up': 'What happened while you were busy.',
    'get-nerdy': 'Code, robots and shiny gadgets.',
};

export function MoodSection({ mood, children }: { mood: Mood; children?: ReactNode }) {
    const MoodIcon = MOOD_ICONS[mood.id];

    return (
        <section className="discover-mood" style={{ '--mood': `var(--color-field-${mood.color})` }}>
            <div className="discover-opener">
                <h2 className="discover-mood-name">
                    <span aria-hidden="true" className="discover-mood-sticker">
                        <MoodIcon strokeWidth={2} />
                    </span>
                    {mood.name}
                </h2>
                <p className="text-ui text-ink-2">{OPENING_LINES[mood.id]}</p>
            </div>
            {children}
        </section>
    );
}
