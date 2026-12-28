// The "+1" on the Front Page tab: the feeds followed on Discover since the front page was last open.

import '../../../helpers/popover';
import { nameIgnoringSpaces, withDom } from '../../../helpers/dom';
import type { PreferencesResponse, Subscription } from '@frontpage/shared';
import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { FollowButton } from '../../../../src/app/(app)/_components/follow-button';
import { FrontPageNews } from '../../../../src/app/(app)/_components/front-page-news';
import { stubApi, type ApiStub } from '../../../helpers/api';
import { resetMedia, setMedia } from '../../../helpers/media';
import { path } from '../../../helpers/navigation';
import { CATEGORY_LIST, PREFERENCES, ReaderScreen, subscription } from '../../../helpers/reader';
import { DEVICE_REDUCES_MOTION } from '../../../../src/lib/preferences/reduced-motion';

withDom();

let api: ApiStub;

beforeEach(() => {
    setMedia(DEVICE_REDUCES_MOTION, true);
    path.name = '/discover';
    api = stubApi();
    api.answer('GET', '/api/categories', ...Array.from({ length: 5 }, () => ({ body: CATEGORY_LIST })));
});

afterEach(() => {
    path.name = '/all';
    resetMedia();
    api.restore();
});

// Discover's tip is closed, or a follow there would save that too.
const SEEN: PreferencesResponse = { preferences: { ...PREFERENCES.preferences, seen: ['tip-discover'] } };

const NASA = subscription('s-nasa', 'f-nasa', 'NASA', 'design');

function Screen({ followed }: { followed: Subscription[] }) {
    return (
        <ReaderScreen lists={{ categories: CATEGORY_LIST, subscriptions: { subscriptions: followed }, preferences: SEEN }}>
            <FrontPageNews />
            <FollowButton feed={{ id: 'f-nasa', title: 'NASA' }} />
        </ReaderScreen>
    );
}

const news = () => document.querySelector('[data-news]')?.textContent ?? null;
const press = (name: string) => act(async () => screen.getByRole('button', { name: nameIgnoringSpaces(name) }).click());

describe('FrontPageNews', () => {
    test('a feed followed earlier is no news', () => {
        render(<Screen followed={[NASA]} />);

        expect(news()).toBeNull();
    });

    test('counts a follow at once, and an undo takes it away', async () => {
        api.answer('POST', '/api/subscriptions/catalogue', { body: { subscriptions: [NASA], newCategoryIds: [], newSubscriptionIds: ['s-nasa'] } });
        api.answer('POST', '/api/subscriptions/delete', { body: { undo: null } });
        render(<Screen followed={[]} />);

        await press('Follow NASA');
        expect(news()).toBe('+1');
        // The button has told a screen reader already.
        expect(document.querySelector('[data-news]')?.getAttribute('aria-hidden')).toBe('true');

        await press('Following NASA');
        expect(news()).toBeNull();
        await waitFor(() => expect(api.requests.some((request) => request.path === '/api/subscriptions/delete')).toBe(true));
    });

    test('is gone once the front page has been open', async () => {
        api.answer('POST', '/api/subscriptions/catalogue', { body: { subscriptions: [NASA], newCategoryIds: [], newSubscriptionIds: ['s-nasa'] } });

        const page = render(<Screen followed={[]} />);

        await press('Follow NASA');

        path.name = '/category/design';
        page.rerender(<Screen followed={[]} />);
        expect(news()).toBeNull();

        path.name = '/discover';
        page.rerender(<Screen followed={[]} />);
        expect(news()).toBeNull();
    });
});
