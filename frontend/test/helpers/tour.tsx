// The front page and an article as far as the tour can tell: their controls, what those open, and the note, in the
// reader's providers, which load the guide. Call withDom() in the test file first, and showTour() before each test.

import { path } from './navigation';
import './popover';
import type { Hint } from '@frontpage/shared';
import { act, render, screen } from '@testing-library/react';
import type { MouseEvent, ReactNode } from 'react';
import { TourNote } from '../../src/app/(app)/_components/tour-note';
import { LibrarySourceContext } from '../../src/app/(app)/_lib/library-source';
import { READER_SOURCE } from '../../src/app/(app)/_lib/reader-source';
import { UnverifiedContext } from '../../src/app/(app)/_lib/tour-store';
import { DEVICE_REDUCES_MOTION } from '../../src/lib/preferences/reduced-motion';
import type { ApiStub } from './api';
import { setMedia } from './media';
import { CATEGORY_LIST, PREFERENCES, ReaderScreen, SUBSCRIPTION_LIST, type FixtureLists } from './reader';

export interface FakePage {
    seen?: Hint[];
    feeds?: number;
    // On a phone the categories are behind ☰.
    isPhone?: boolean;
    isLoading?: boolean;
    hasStories?: boolean;
    // An article that didn't load: its title and nothing else.
    isBroken?: boolean;
    // Aa and ⋯ on their way from the article's row to its bar: for a moment neither is there.
    isBetweenBars?: boolean;
    // The only category is a name field for now, without its ⋯.
    isRenaming?: boolean;
    // The reader whose "Verify your email" is still open.
    unverifiedId?: string;
    children?: ReactNode;
}

export const STORY = '/all/x7Kp2mQa';

// The stories pressed: a test then goes there itself, as Next draws the page and its address together.
export const opened: string[] = [];

function openStory(event: MouseEvent) {
    event.preventDefault();
    opened.push(STORY);
}

function Layer({ name }: { name: string }) {
    return <div popover="auto" data-testid={name} />;
}

function FrontPage({ isLoading, hasStories = true }: FakePage) {
    return (
        <>
            <TourNote page="front-page" />
            <h1 tabIndex={-1}>Front Page</h1>
            {isLoading && <p data-skeleton>Loading</p>}
            <div data-layout="list">
                {hasStories && !isLoading && (
                    <article className="article-row">
                        <span data-tour="story-dot">1 hr ago</span>
                        <h3><a href={STORY} onClick={openStory}>A Story</a></h3>
                    </article>
                )}
                {hasStories && !isLoading && (
                    <article className="article-row">
                        <h3><a href="https://example.test/post" target="_blank" rel="noreferrer" onClick={(event) => event.preventDefault()}>On Its Own Site</a></h3>
                    </article>
                )}
            </div>
        </>
    );
}

function Article({ isLoading, isBroken, isBetweenBars }: FakePage) {
    return (
        <>
            {isLoading && <p data-skeleton>Loading</p>}
            {!isLoading && !isBroken && !isBetweenBars && (
                <>
                    <button type="button" data-tour="reading-settings">Aa</button>
                    <Layer name="tuner" />
                    <span data-tour="article-menu"><button type="button">More for A Story</button><Layer name="article-actions" /></span>
                </>
            )}
            <TourNote page="article" />
            <h1 tabIndex={-1}>A Story</h1>
        </>
    );
}

export function Reader({ lists, children }: { lists?: FixtureLists; children: ReactNode }) {
    return (
        <ReaderScreen lists={lists}>
            <LibrarySourceContext value={READER_SOURCE}>{children}</LibrarySourceContext>
        </ReaderScreen>
    );
}

function Shell(page: FakePage) {
    const { seen = [], feeds = 3, isPhone = false, isRenaming = false, unverifiedId = null, children } = page;
    const lists = {
        categories: CATEGORY_LIST,
        subscriptions: { subscriptions: SUBSCRIPTION_LIST.subscriptions.slice(0, feeds) },
        preferences: { preferences: { ...PREFERENCES.preferences, seen } },
    };

    return (
        <UnverifiedContext value={unverifiedId}>
            <Reader lists={lists}>
                <header>
                    {isPhone && <button type="button" data-tour="menu-button">Open Menu</button>}
                    <dialog data-testid="drawer" />
                    <button type="button" data-tour="search">Search</button>
                    <dialog data-testid="palette" />
                </header>
                {!isPhone && !isRenaming && <span data-tour="category-menu"><button type="button">More for Design</button><Layer name="category-actions" /></span>}
                <input aria-label="Name" />
                <main>{path.name === '/all' ? <FrontPage {...page} /> : path.name === STORY ? <Article {...page} /> : <h1 tabIndex={-1}>Settings</h1>}</main>
                {children}
            </Reader>
        </UnverifiedContext>
    );
}

// Room for a bubble, everything in sight, and no motion.
export function showTour() {
    opened.length = 0;
    setMedia(DEVICE_REDUCES_MOTION, true);
    Object.assign(document, { elementsFromPoint: () => [document.body] });
    Object.assign(HTMLElement.prototype, {
        getBoundingClientRect(this: HTMLElement) {
            return this.matches('[popover]') ? new DOMRect(0, 0, 1440, 900) : new DOMRect(700, 300, 40, 40);
        },
        scrollIntoView: () => {},
        getAnimations: () => [],
    });
}

export function hideTour() {
    Reflect.deleteProperty(document, 'elementsFromPoint');
    ['getBoundingClientRect', 'scrollIntoView', 'getAnimations'].forEach((name) => Reflect.deleteProperty(HTMLElement.prototype, name));
    path.name = '/all';
    window.history.replaceState(null, '', '/');
}

// Draws the page at an address; `at` moves on to another one, as a link would, and `draw` changes the one there is.
export async function openPage(address: string, start: FakePage = {}) {
    let page = start;

    path.name = address;
    window.history.replaceState(null, '', address);

    const { rerender } = render(<Shell {...page} />);

    async function draw(changes: FakePage = {}) {
        page = { ...page, ...changes };
        window.history.replaceState(null, '', path.name);
        rerender(<Shell {...page} />);
        await settle();
    }

    await settle();

    return {
        draw,
        at: async (next: string) => {
            path.name = next;
            await draw();
        },
    };
}

// Observers answer after the change they saw, and the guide's code comes in after the tour has started.
export const settle = () => act(() => Bun.sleep(5));

export async function press(name: string) {
    await act(async () => {
        const button = screen.getByRole('button', { name });

        button.focus();
        button.click();
        await Bun.sleep(5);
    });
}

// Opens what a control opens, and closes it: the step done by doing it.
export async function use(testId: string) {
    const layer = screen.getByTestId(testId);
    const [open, close] = layer instanceof HTMLDialogElement
        ? [() => layer.setAttribute('open', ''), () => layer.removeAttribute('open')]
        : [() => layer.showPopover(), () => layer.hidePopover()];

    act(open);
    await settle();
    act(close);
    await settle();
}

export const bubble = () => document.querySelector<HTMLElement>('.hint-bubble');
// What a screen reader is told of it without the focus moving there.
export const bubbleSays = () => bubble()?.closest('[popover]')?.previousElementSibling?.textContent ?? null;
export const bubbleTitle = () => bubble()?.querySelector('strong')?.textContent ?? null;
export const note = () => screen.queryByRole('region', { name: 'Tour' });

// What was sent to the account, as each hint was saved.
export const saved = (api: ApiStub) => api.requests.filter(({ method }) => method === 'PATCH').map(({ body }) => (body as { seen: Hint[] }).seen).flat();
