// The welcome's two pages and what they share: the reader's picks, the bar with the buttons and the small front page.

import { useState, type ReactNode } from 'react';
import { feedCount } from '../feed-count';
import { usePageTurn } from '../hooks/use-page-turn';
import { followIds, previewStories, toggleMood, type Picks } from '../picks';
import { FeedsPage } from './feeds-page';
import { MoodTiles } from './mood-tiles';
import { LatestStory, SmallFrontPage } from './small-front-page';
import { TurningPages } from './turning-pages';
import { WelcomeButtons } from './welcome-buttons';
import type { WelcomeDiscover } from '../welcome-discover';

interface WelcomePagesProps {
    readerName: string;
    discover: WelcomeDiscover;
    startingPicks: Picks;
    onPicksChange: (picks: Picks) => void;
    onFollow: (feedIds: string[], button: HTMLElement) => void;
    isFollowing: boolean;
    // Follow or Skip is on its way: the picks and the page stay as they are.
    isLeaving: boolean;
    // A message about something that failed.
    problem: ReactNode;
    // A message about the page the reader left goes with it.
    onTurned: () => void;
}

export function WelcomePages({ readerName, discover, startingPicks, onPicksChange, onFollow, isFollowing, isLeaving, problem, onTurned }: WelcomePagesProps) {
    const [firstPicks] = useState(startingPicks);
    const [picks, setPicks] = useState(startingPicks);
    const [needsPick, setNeedsPick] = useState(false);
    const [said, setSaid] = useState('');
    const { page, seeFeeds, goBack, rest, isResting } = usePageTurn(picks.moods.length > 0);
    const [firstPage] = useState(page);
    const isOnFeeds = page === 'feeds';
    const feedIds = followIds(picks, discover);

    function change(next: Picks) {
        // Follow has forgotten the saved picks; a change now would write them back.
        if (isLeaving)
            return;

        setPicks(next);
        setNeedsPick(false);
        setSaid(next.moods.length > 0 ? `${feedCount(followIds(next, discover).length)} on your front page` : '');
        onPicksChange(next);
    }

    // On page 1 a mood is needed, on page 2 a feed.
    function goOn(button: HTMLElement) {
        const isMissing = isOnFeeds ? feedIds.length === 0 : picks.moods.length === 0;

        setNeedsPick(isMissing);

        if (isMissing)
            return;

        if (isOnFeeds)
            onFollow(feedIds, button);
        else
            seeFeeds();
    }

    function settle() {
        rest();
        setNeedsPick(false);
        onTurned();
    }

    return (
        <TurningPages page={page} onTurned={settle}>
            {/* Unseen on page 2, where a computer still takes the page's place from it (welcome.css). */}
            <section data-page="moods" inert={isOnFeeds} aria-hidden={isOnFeeds || undefined} className="welcome-moods">
                <h1 tabIndex={-1} className="welcome-title">Welcome, {readerName}!</h1>
                <p className="welcome-line">Pick what you like, and we’ll make you a front page.</p>
                <MoodTiles categories={discover.categories} picked={picks.moods} onToggle={(mood) => change(toggleMood(picks, mood))} />
            </section>
            <div className="welcome-rest">
                <div className="welcome-column">
                    {isOnFeeds && (
                        <section data-page="feeds" className="welcome-feeds">
                            <FeedsPage categories={discover.categories} picks={picks} onChange={change} onOpened={(name) => setSaid(`${name}, open`)} />
                        </section>
                    )}
                    <WelcomeButtons
                        page={page}
                        above={<LatestStory story={previewStories(picks, discover)[0]} />}
                        feeds={feedIds.length}
                        isFollowing={isFollowing}
                        needsPick={needsPick}
                        problem={problem}
                        onBack={() => isLeaving || isResting() || goBack()}
                        onGoOn={(button) => isLeaving || isResting() || goOn(button)}
                    />
                </div>
                <SmallFrontPage readerName={readerName} discover={discover} picks={picks} isUntouched={picks === firstPicks} isFirstLook={firstPage === 'moods'} />
            </div>
            <p role="status" className="sr-only">
                {said}
            </p>
        </TurningPages>
    );
}
