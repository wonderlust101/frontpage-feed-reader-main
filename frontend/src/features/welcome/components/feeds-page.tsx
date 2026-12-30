// Page 2: what a feed is, in three drawings, and the feeds of every picked mood on one sticker sheet, a mood at a time.

import { MOODS, type MoodId } from '@frontpage/shared/catalogue';
import { useRef, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { flushSync } from 'react-dom';
import { landMoods } from '../mood-flight';
import { feedsOn, type Picks } from '../picks';
import { pressOn } from '../press-on';
import { HowItWorks } from './how-it-works';
import { MoodStrip, NextMood, panelId, tabId, type Mood } from './mood-strip';
import { TearSheet } from './tear-sheet';
import type { WelcomeCategory } from '../welcome-discover';

interface FeedsPageProps {
    categories: WelcomeCategory[];
    picks: Picks;
    onChange: (picks: Picks) => void;
    // A mood was opened: its name, to read out.
    onOpened: (name: string) => void;
}

export function FeedsPage({ categories, picks, onChange, onOpened }: FeedsPageProps) {
    const sheet = useRef<HTMLDivElement>(null);
    const [lastOpened, setLastOpened] = useState<MoodId | null>(null);
    const moods = MOODS.filter((mood) => picks.moods.includes(mood.id));
    const found = moods.findIndex((mood) => mood.id === lastOpened);
    const at = Math.max(0, found);
    const openMood = moods[at]!.id;
    const next = moods[at + 1];

    function open(mood: Mood, event: MouseEvent | KeyboardEvent) {
        if (mood.id === openMood)
            return;

        flushSync(() => setLastOpened(mood.id));
        onOpened(mood.name);

        const tab = document.getElementById(tabId(mood.id));
        const panel = document.getElementById(panelId(mood.id));

        if (!tab || !panel)
            return;

        // A press never waits for the stickers that still fly to the strip.
        landMoods();

        // By keyboard (a click without a pointer has no detail) the sheet is simply there.
        if (event.detail > 0)
            pressOn(panel, tab);
    }

    function openNext(mood: Mood, event: MouseEvent) {
        open(mood, event);

        // From the end of a long sheet to the top of the next.
        if (sheet.current && sheet.current.getBoundingClientRect().top < 0)
            sheet.current.scrollIntoView();

        document.getElementById(tabId(mood.id))?.focus({ preventScroll: true });
    }

    function countOf(mood: Mood): number {
        return categories.filter((category) => category.mood === mood.id).flatMap((category) => feedsOn(picks, category)).length;
    }

    return (
        <>
            <h1 tabIndex={-1} className="welcome-title">Meet Your Feeds</h1>
            <HowItWorks />
            <div ref={sheet} className="welcome-sheet">
                {moods.length > 1 && <MoodStrip moods={moods} openMood={openMood} countOf={countOf} onOpen={open} />}
                <TearSheet moods={moods} openMood={openMood} categories={categories} picks={picks} onChange={onChange} />
                {next && <NextMood mood={next} onOpen={openNext} />}
            </div>
        </>
    );
}
