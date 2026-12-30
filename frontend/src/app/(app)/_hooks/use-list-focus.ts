// Where focus and the scroll stand in an article list as its rows change: after a new layout, after Load more, and back
// from the reader. Its effects run in this order, each after the commit that drew the rows it looks for.

import type { PageLayout } from '@frontpage/shared';
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { useFeedbackActions } from '@/components/feedback/feedback-store';
import { useReaderNavStore } from '../_lib/reader-nav-store';

interface ListFocus {
    // Rows from `from` on are being loaded; `moveFocus`: to the first of them once drawn (never for an auto-load).
    expectRows: (from: number, moveFocus: boolean) => void;
    // They won't come: a failure, or only repeats.
    expectNone: () => void;
}

export function useListFocus(listRef: RefObject<HTMLDivElement | null>, layout: PageLayout): ListFocus {
    const { announce } = useFeedbackActions();
    const readerNav = useReaderNavStore();
    // Where the page being loaded starts, what had focus when it was asked for and whether to move it, until its rows are
    // on screen. Hiding or leaving the list drops it, so focus never moves on return.
    const loading = useRef<{ from: number; focus: Element | null; moveFocus: boolean } | null>(null);

    // A layout changed from this tab keeps the row that was at the top where it was (a change from another tab has no
    // anchor), before the new layout is painted. The row that had focus was drawn anew, so its title takes focus back,
    // only while focus is nowhere: Undo may have sent it to its own control.
    useLayoutEffect(() => {
        const anchor = readerNav.getState().takeLayoutAnchor();
        const title = (shortId: string) => listRef.current?.querySelector<HTMLElement>(`article h3 a[href$="/${CSS.escape(shortId)}"]`);
        const article = anchor && title(anchor.shortId)?.closest('article');
        const focused = anchor?.focusedId && title(anchor.focusedId);

        // A page still at its top stays there: the new layout starts from its header, not mid-list.
        if (anchor && article && !anchor.atTop)
            window.scrollBy(0, article.getBoundingClientRect().top - anchor.top);

        if (focused && (document.activeElement === null || document.activeElement === document.body))
            focused.focus({ preventScroll: true });
    }, [listRef, layout, readerNav]);

    useEffect(() => () => {
        loading.current = null;
    }, []);

    // After the commit that draws a loaded page: say how many came, then focus the first one on the next frame, so the
    // move doesn't cut the announcement off. Only when focus is still where Load more left it: never mid-typing elsewhere.
    useEffect(() => {
        const mark = loading.current;
        const rows = listRef.current?.querySelectorAll('article');
        const article = mark === null ? undefined : rows?.[mark.from];

        if (mark === null || !rows || !article)
            return;

        const added = rows.length - mark.from;

        loading.current = null;
        announce(`${added} more ${added === 1 ? 'article' : 'articles'}`);

        requestAnimationFrame(() => {
            const active = document.activeElement;

            // An auto-load never moves focus, unless it has landed on Load more meanwhile: its next Enter would skip these rows.
            if (mark.moveFocus ? active === mark.focus || active === null || active === document.body : active?.hasAttribute('data-load-more'))
                (article.querySelector<HTMLElement>('h3 a') ?? article).focus();
        });
    });

    // Back from the reader asks for the row it opened: once that row is drawn, its title takes focus where the list's scroll
    // came back to, so the next Tab carries on from it. Only while focus is nowhere: it never takes focus from elsewhere.
    useEffect(() => {
        const nav = readerNav.getState();
        const link = nav.returnTo === null ? null : listRef.current?.querySelector<HTMLElement>(`article h3 a[href$="/${CSS.escape(nav.returnTo)}"]`);

        if (!link)
            return;

        nav.setReturnTo(null);

        if (document.activeElement === null || document.activeElement === document.body) {
            link.focus({ preventScroll: true });

            // A rotation or resize can change Cards' columns and move the card off screen or under the sticky headings (its
            // scroll margin); one fully clear of both stays where it is. A frame later: the browser restores the list's old
            // scroll after this effect.
            const card = link.closest('article');

            requestAnimationFrame(() => {
                if (!card?.isConnected)
                    return;

                const { top, bottom } = card.getBoundingClientRect();
                const clearOf = parseFloat(getComputedStyle(card).scrollMarginTop) || 0;

                if (top < clearOf || bottom > window.innerHeight)
                    card.scrollIntoView({ block: 'nearest' });
            });
        }
    });

    return {
        expectRows: (from, moveFocus) => {
            loading.current = { from, focus: document.activeElement, moveFocus };
        },
        expectNone: () => {
            loading.current = null;
        },
    };
}
