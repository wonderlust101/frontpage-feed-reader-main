// The element that holds the welcome's pages, and what happens as one turns into the other: the focus goes to the new title, the picked
// moods' stickers fly to their new places, and the page comes in from its side.

import { Component, createRef, type FocusEvent, type ReactNode } from 'react';
import { isMotionReduced } from '@/lib/preferences/reduced-motion';
import { tokenEasing } from '@/lib/token-easing';
import type { WelcomePage } from '../hooks/use-page-turn';
import { flyMoods, moodPlaces, type MoodPlaces } from '../mood-flight';

interface TurningPagesProps {
    page: WelcomePage;
    onTurned: () => void;
    // Each page is marked data-page.
    children: ReactNode;
}

// A class, because only getSnapshotBeforeUpdate sees the old page once more before React changes it, however the turn came about: a
// press, or the browser's Back and Forward, which Next answers before any listener of ours hears of them.
export class TurningPages extends Component<TurningPagesProps> {
    private readonly pages = createRef<HTMLElement>();

    override getSnapshotBeforeUpdate({ page }: TurningPagesProps): MoodPlaces | null {
        const old = page === this.props.page ? null : this.pageOf(page);

        return old && moodPlaces(old);
    }

    override componentDidUpdate(_: TurningPagesProps, __: unknown, places: MoodPlaces | null) {
        const { page, onTurned } = this.props;
        const drawn = places && this.pageOf(page);

        if (!drawn)
            return;

        onTurned();
        window.scrollTo(0, 0);
        drawn.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
        flyMoods(places, drawn, page === 'feeds');

        // Page 2 lies to the right.
        if (!isMotionReduced())
            drawn.animate({ opacity: [0, 1], translate: [page === 'feeds' ? '1.25rem' : '-1.25rem', '0'] }, { duration: 240, easing: tokenEasing('out') });
    }

    override render() {
        return (
            <main ref={this.pages} data-shows={this.props.page} onFocus={bringClear} className="welcome-main">
                {this.props.children}
            </main>
        );
    }

    private pageOf(page: WelcomePage): HTMLElement | null {
        return this.pages.current?.querySelector<HTMLElement>(`[data-page="${page}"]`) ?? null;
    }
}

// What the keyboard lands on is never under the bar: Firefox leaves a control that only half shows where it is. By its scroll margin.
function bringClear({ target }: FocusEvent<HTMLElement>) {
    if (target.matches(':focus-visible'))
        target.scrollIntoView({ block: 'nearest' });
}
