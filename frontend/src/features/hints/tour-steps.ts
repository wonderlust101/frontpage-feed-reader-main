// What the tours say and point at, page by page, as plain data. `target` is the control's `data-tour` name.

import type { Hint } from '@frontpage/shared';

export type TourPage = 'front-page' | 'article' | 'subscriptions';

// Where the whole tour stops: the three pages with a tour of their own, and Discover, whose tip is its one step.
export type TourStop = TourPage | 'discover';

// The stops a question can lead to: the whole tour starts at the front page.
export type NextStop = Exclude<TourStop, 'front-page'>;

// Every place with a tour or a tip.
export type HintPage = TourStop | 'category' | 'feed' | 'add-feed';

export interface TourStep {
    target: string;
    title: string;
    text: { mouse: string; touch: string };
    // The bubble starts where its control does: one at the start of a long row.
    isAtStart?: boolean;
}

export interface PageStep extends TourStep {
    // The same step where the categories are behind ☰: used whenever that button is on the page.
    phone?: TourStep;
    // The control that makes this step's own appear: while that one is there, this step counts as there too.
    needs?: string;
    // The page has a Done button of its own beside this step, so the bubble's says Finish.
    button?: 'Finish';
}

// What a note or the bubble says, and its answers. Without `yes` there is only a way to close it.
export interface TourMessage {
    title: string;
    text: string;
    yes?: string;
    no: string;
}

// Marks in a text for what the bubble draws itself: the ⋯ button's icon, and the search shortcut (Ctrl K, or ⌘K on Apple).
export const MORE = '{more}';
export const SEARCH_KEY = '{search-key}';

const MENU_BUTTON = 'menu-button';
const SELECT = 'select-feeds';

export const END_TOUR = 'End Tour';

// The bubble's title for a moment, once the reader did the step instead of pressing Next.
export const STEP_DONE = 'That’s It!';

// The lead of the message after No Thanks; the rest is stoppedMessage's text.
export const DECLINED = 'No Problem';

// What the account remembers once a page's tour or tip is over.
export const HINT_OF: Record<HintPage, Hint> = {
    'front-page': 'tour-front-page',
    article: 'tour-article',
    subscriptions: 'tour-subscriptions',
    discover: 'tip-discover',
    category: 'tip-category',
    feed: 'tip-feed',
    'add-feed': 'tip-add-feed',
};

export const TOUR_STEPS: Record<TourStop, readonly PageStep[]> = {
    'front-page': [
        { target: 'story-dot', title: 'This Dot Means New', text: always('Open the story and the dot goes away.') },
        {
            target: 'category-menu',
            title: 'Tidy Your Categories',
            text: byPointer(`${MORE} to rename one or change its color.`),
            phone: { target: MENU_BUTTON, title: 'Find Your Categories', text: byPointer('here to see them all.') },
        },
        {
            target: 'search',
            title: 'Jump Anywhere',
            text: {
                mouse: `Press ${SEARCH_KEY} and type the name of a feed or category.`,
                touch: 'Tap here and type the name of a feed or category.',
            },
        },
    ],
    article: [
        { target: 'reading-settings', title: 'Make It Comfortable', text: byPointer('Aa to change the text size.') },
        { target: 'article-menu', title: 'More You Can Do', text: byPointer(`${MORE} to mark it unread or copy its link.`) },
    ],
    discover: [
        { target: 'follow', title: 'Found Something Good?', text: byPointer('Follow and its new articles show up on your front page.') },
    ],
    subscriptions: [
        { target: SELECT, title: 'Change Several at Once', text: byPointer('Select.') },
        { target: 'feed-checkbox', title: 'Pick a Few Feeds', text: always('Tick the ones you want to change.'), needs: SELECT, isAtStart: true },
        { target: 'move-to', title: 'Choose What Happens', text: always('Move them to another category, for example.'), needs: SELECT, button: 'Finish' },
    ],
};

// Asked after a page's last step, about the page after it.
export const QUESTIONS: Record<NextStop, TourMessage> = {
    article: { title: 'Next: Reading an Article', text: '2 quick steps.', yes: 'Show Me', no: 'That’s Enough' },
    discover: { title: 'Next: Discover', text: 'Just one tip, on the page where you’ll find more feeds.', yes: 'Show Me', no: 'That’s Enough' },
    subscriptions: { title: 'Last Stop: Subscriptions', text: '3 quick steps, and you’ve seen it all.', yes: 'Show Me', no: 'That’s Enough' },
};

// The stickers in a question, read out.
export function pagesSeenLabel(seen: number, all: number): string {
    return `${seen} of ${all} pages seen`;
}

// The note on top the first time a page opens. `steps`: how many of its steps are there. `pages`: how many the tour has from
// here on, this one included.
export function offerMessage(page: TourPage, { steps, pages }: { steps: number; pages: number }): TourMessage {
    switch (page) {
        case 'front-page':
            return { title: 'Your front page is ready.', text: `A short tour of ${pages === 1 ? 'this page' : `${pages} pages`}. Stop whenever you like.`, yes: 'Show Me Around', no: 'No Thanks' };
        case 'article':
            return { title: 'First article?', text: `See how to make reading comfortable in ${steps === 1 ? 'one quick step' : `${steps} quick steps`}.`, yes: 'Show Me Around', no: 'No Thanks' };
        case 'subscriptions':
            return { title: 'Lots of feeds?', text: 'See how to change several at once.', yes: 'Show Me How', no: 'No Thanks' };
    }
}

// The same note once a tour was left halfway.
export function resumeMessage(stepsLeft: number): TourMessage {
    return {
        title: 'Finish the tour?',
        text: stepsLeft === 1 ? 'Just one step left.' : `${stepsLeft} steps left.`,
        yes: 'Resume Tour',
        no: END_TOUR,
    };
}

// `page`: the last stop. Only Subscriptions can have moved feeds, so only there it says where they are.
export function goodbyeMessage(page: TourStop, changed: boolean): TourMessage {
    const feeds = changed ? 'Your feeds are where you put them. ' : 'Your feeds are just as you left them. ';

    return {
        title: 'That’s the Whole Tour!',
        text: `${page === 'subscriptions' ? feeds : ''}Enjoy your front page.`,
        yes: 'Go to My Front Page',
        no: 'Close',
    };
}

// After That's Enough: where the tour is from now on. The account is behind ☰ where there is one.
export function stoppedMessage(controls: readonly string[]): TourMessage {
    const place = controls.includes(MENU_BUTTON) ? 'the menu at the top left' : 'your account menu';

    return { title: `${DECLINED}!`, text: `If you change your mind, the tour is in ${place}.`, no: 'Close' };
}

export function always(text: string): TourStep['text'] {
    return { mouse: text, touch: text };
}

export function byPointer(what: string): TourStep['text'] {
    return { mouse: `Press ${what}`, touch: `Tap ${what}` };
}
