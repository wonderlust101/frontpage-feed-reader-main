// The four small first-time tips, as plain data: what each says and points at. Discover's is also the whole tour's step there.

import { always, byPointer, MORE, TOUR_STEPS, type HintPage, type TourStep } from './tour-steps';

export type TipPage = Extract<HintPage, 'discover' | 'category' | 'feed' | 'add-feed'>;

// `name`: the category's. `isPhone`: its layouts are in the page's ⋯ there.
export function tipFor(page: TipPage, { name, isPhone }: { name: string; isPhone: boolean }): TourStep {
    switch (page) {
        case 'discover':
            return TOUR_STEPS.discover[0]!;
        case 'category': {
            const title = `Give ${name} Its Own Look`;

            return isPhone
                ? { target: 'page-menu', title, text: byPointer(`${MORE} to pick a layout just for ${name}.`) }
                : { target: 'page-layout', title, text: always(`Pick a layout here and only ${name} changes.`) };
        }
        case 'feed':
            return { target: 'page-menu', title: 'Not Quite Right?', text: byPointer(`${MORE} to move this feed, rename it or unsubscribe.`) };
        case 'add-feed':
            return { target: 'add-address', title: 'Not on Discover?', text: always('Paste any site’s address and we’ll look for its feed.') };
    }
}
