// The /welcome address: a reader with feeds goes to the front page; one without sees it, seen before or not, with the picks
// this browser keeps for them, also when the feeds or their own lists couldn't be loaded.

import { afterEach, beforeEach, describe, expect, mock, test } from 'bun:test';
import type { ReactElement } from 'react';
import type { WelcomeDiscover } from '../../../../src/features/welcome/welcome-discover';
import type { Picks } from '../../../../src/features/welcome/picks';
import { stubApi, type ApiStub, type StubAnswer } from '../../../helpers/api';
import { smallDiscover } from '../../../helpers/small-discover';
import '../../../helpers/navigation';
import { SUBSCRIPTION_LIST } from '../../../helpers/reader';
import { holdConnection, request } from '../../../helpers/request-headers';

mock.module('server-only', () => ({}));

const realCache = await import('next/cache');

mock.module('next/cache', () => ({ ...realCache, cacheLife: () => {} }));
process.env.API_URL = 'http://api.test';

const { welcomeDiscover } = await import('../../../../src/features/welcome/welcome-discover');
const { default: WelcomePage } = await import('../../../../src/app/(app)/welcome/page');

const DISCOVER = smallDiscover();

let api: ApiStub;

beforeEach(() => {
    api = stubApi();
    request.cookie = 'better-auth.session_token=abc';
});

afterEach(() => {
    request.cookie = '';
    api.restore();
});

const SESSION = { session: {}, user: { id: 'reader-a', name: ' Sam Rivera ', email: 'sam@example.com', emailVerified: false } };

function answer({ subscriptions, discover }: { subscriptions?: StubAnswer; discover?: StubAnswer } = {}) {
    api.answer('GET', '/api/auth/get-session', { body: SESSION });
    api.answer('GET', '/api/subscriptions', subscriptions ?? { body: { subscriptions: [] } });
    api.answer('GET', '/api/guest/discover', discover ?? { body: DISCOVER });
}

type Screen = ReactElement<{ userId: string; readerName: string; discover: WelcomeDiscover | null; startingPicks: Picks }>;

// The page is a <Suspense> around the part that reads the request.
function drawn(): Promise<Screen> {
    const { children: part } = (WelcomePage() as ReactElement<{ children: ReactElement<object, (props: object) => Promise<Screen>> }>).props;

    return part.type(part.props);
}

async function redirectOf(): Promise<string> {
    const error = await drawn().catch((caught: { digest: string }) => caught);

    return (error as { digest: string }).digest;
}

describe('welcome page', () => {
    test('greets a reader without feeds by their first name, with the catalogue\'s feeds and nothing picked', async () => {
        answer();

        expect((await drawn()).props).toEqual({ userId: 'reader-a', readerName: 'Sam', discover: welcomeDiscover(DISCOVER), startingPicks: { moods: [], on: [], out: [], off: [] } });
    });

    test('draws the picks this browser keeps for them', async () => {
        request.cookie = 'better-auth.session_token=abc; frontpage-welcome-picks=reader-a:teach-me:nasa::';
        answer();

        expect((await drawn()).props.startingPicks).toEqual({ moods: ['teach-me'], on: ['nasa'], out: [], off: [] });
    });

    test('without the catalogue\'s feeds it still shows, so Skip works', async () => {
        answer({ discover: { status: 500 } });

        expect((await drawn()).props.discover).toBeNull();
    });

    test('when their own feeds can\'t be read, nobody is sent anywhere', async () => {
        answer({ subscriptions: { status: 500 } });

        expect((await drawn()).props.discover).toEqual(welcomeDiscover(DISCOVER));
    });

    test('sends a reader with feeds to the front page', async () => {
        api.answer('GET', '/api/auth/get-session', { body: SESSION });
        api.answer('GET', '/api/subscriptions', { body: SUBSCRIPTION_LIST });

        const connection = holdConnection();
        let isSent = false;
        const sent = redirectOf().finally(() => (isSent = true));

        await connection.asked;
        await new Promise((resolve) => setTimeout(resolve));
        expect(isSent).toBeFalse();
        connection.release();
        expect(await sent).toContain(';/all;');
    });

    test('with an ended session, goes through /signed-out and back', async () => {
        api.answer('GET', '/api/auth/get-session', { status: 401 });

        expect(await redirectOf()).toContain('/signed-out?next=%2Fwelcome');
    });
});
