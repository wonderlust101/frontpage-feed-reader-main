// The sticker sheet: every picked mood's feeds, one mood on top. A tear line separates what the reader starts with from what they can
// add. A sheet that isn't open is inert, and keeps its room on a computer, so the buttons below stay where they are.

import type { MoodId } from '@frontpage/shared/catalogue';
import { CategoryTape } from '@/components/ui/category-tape';
import { categoryState, feedsOn, isFeedOn, NO_PICKS, toggleCategory, toggleFeed, type Picks } from '../picks';
import { FeedPick } from './feed-pick';
import { panelId, tabId, type Mood } from './mood-strip';
import { PickBox } from './pick-box';
import type { WelcomeCategory } from '../welcome-discover';
import './tear-sheet.css';

interface TearSheetProps {
    moods: Mood[];
    openMood: MoodId;
    categories: WelcomeCategory[];
    picks: Picks;
    onChange: (picks: Picks) => void;
}

export function TearSheet({ moods, openMood, categories, picks, onChange }: TearSheetProps) {
    return (
        <div className="sticker-paper tear-sheet">
            {moods.map((mood) => {
                const isOpen = mood.id === openMood;
                // With one mood there is no strip, so nothing it would be the panel of.
                const name = moods.length > 1 ? { role: 'tabpanel', 'aria-labelledby': tabId(mood.id) } : { 'aria-label': mood.name };

                return (
                    <section key={mood.id} id={panelId(mood.id)} {...name} inert={!isOpen} data-open={isOpen || undefined} className="tear-panel">
                        <div aria-hidden="true" className="tear-heads">
                            <span>Start With These</span>
                            <span>Add More</span>
                        </div>
                        {categories
                            .filter((category) => category.mood === mood.id)
                            .map((category) => <FeedCategory key={category.id} category={category} picks={picks} onChange={onChange} />)}
                    </section>
                );
            })}
        </div>
    );
}

function FeedCategory({ category, picks, onChange }: { category: WelcomeCategory; picks: Picks; onChange: (picks: Picks) => void }) {
    const state = categoryState(picks, category);
    const starting = feedsOn(NO_PICKS, category);
    const others = category.feeds.filter((feed) => !starting.includes(feed));

    const drawFeed = (feed: (typeof others)[number]) => (
        <li key={feed.slug}>
            <FeedPick feed={feed} isOn={isFeedOn(picks, category, feed)} onToggle={() => onChange(toggleFeed(picks, category, feed))} />
        </li>
    );

    return (
        <div className="tear-category">
            <label className="tear-label">
                <span className="tear-tape">
                    <CategoryTape color={state === 'none' ? null : `var(--color-field-${category.color})`}>{category.name}</CategoryTape>
                </span>
                <span className="tear-count">
                    {feedsOn(picks, category).length} of {category.feeds.length}
                </span>
                <PickBox checked={state !== 'none'} isMixed={state === 'some'} onChange={() => onChange(toggleCategory(picks, category))} />
            </label>
            <div className="tear-feeds">
                {/* The role is spelled out: Safari drops it from a list without bullets. */}
                <ul role="list" aria-label={`Start with these in ${category.name}`} className="tear-start">
                    {starting.map(drawFeed)}
                </ul>
                {others.length > 0 && (
                    <>
                        <p aria-hidden="true" className="tear-more">
                            Add More
                        </p>
                        <ul role="list" aria-label={`More in ${category.name}`} className="tear-rest">
                            {others.map(drawFeed)}
                        </ul>
                    </>
                )}
            </div>
        </div>
    );
}
