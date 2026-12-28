// The welcome's pages and what they share: the reader's picks, the bar with the buttons and the small front page.

import type { DiscoverResponse } from '@frontpage/shared';
import { useState, type ReactNode } from 'react';
import { feedCount } from '../feed-count';
import { followIds, lastPickStory, toggleMood, type Picks } from '../picks';
import { MoodTiles } from './mood-tiles';
import { LatestStory, SmallFrontPage } from './small-front-page';
import { WelcomeButtons } from './welcome-buttons';

interface WelcomePagesProps {
    readerName: string;
    discover: DiscoverResponse;
    startingPicks: Picks;
    onPicksChange: (picks: Picks) => void;
    // A message about something that failed.
    problem: ReactNode;
}

export function WelcomePages({ readerName, discover, startingPicks, onPicksChange, problem }: WelcomePagesProps) {
    const [firstPicks] = useState(startingPicks);
    const [picks, setPicks] = useState(startingPicks);
    const [needsPick, setNeedsPick] = useState(false);
    const [said, setSaid] = useState('');

    function change(next: Picks) {
        setPicks(next);
        setNeedsPick(false);
        setSaid(next.moods.length > 0 ? `${feedCount(followIds(next, discover).length)} on your front page` : '');
        onPicksChange(next);
    }

    return (
        <main className="welcome-main">
            <section className="welcome-moods">
                <h1 className="welcome-title">Welcome, {readerName}!</h1>
                <p className="welcome-line">Pick what you like, and we’ll make you a front page.</p>
                <MoodTiles categories={discover.categories} picked={picks.moods} onToggle={(mood) => change(toggleMood(picks, mood))} />
            </section>
            <WelcomeButtons
                above={<LatestStory story={lastPickStory(picks, discover)} />}
                needsPick={needsPick}
                problem={problem}
                onSeeFeeds={() => setNeedsPick(picks.moods.length === 0)}
            />
            <SmallFrontPage readerName={readerName} discover={discover} picks={picks} isUntouched={picks === firstPicks} />
            <p role="status" className="sr-only">
                {said}
            </p>
        </main>
    );
}
