// What stands in for the front page while it loads: nothing, except right after Follow, when the welcome stays on the screen
// until the page has something to show.

import { withDom } from '../../../../helpers/dom';
import { act, render } from '@testing-library/react';
import { afterEach, expect, test } from 'bun:test';
import { startTransition, Suspense, use, useState } from 'react';
import { WelcomeHold } from '../../../../../src/app/(app)/all/_components/welcome-hold';
import { endOpening, openFrontPage } from '../../../../../src/features/welcome/front-page-opening';

withDom();

afterEach(endOpening);

function App({ page }: { page: Promise<string> }) {
    const [isLeaving, setLeaving] = useState(false);

    return (
        <Suspense>
            <button type="button" onClick={() => startTransition(() => setLeaving(true))}>Go</button>
            {isLeaving
                ? <Suspense key="all" fallback={<WelcomeHold />}><Page page={page} /></Suspense>
                : <p>Welcome</p>}
        </Suspense>
    );
}

function Page({ page }: { page: Promise<string> }) {
    return <p>{use(page)}</p>;
}

test.each([[true, 'Welcome'], [false, '']])('after Follow (%s), the screen shows "%s" until the page is there', async (isAfterFollow, meanwhile) => {
    const { promise, resolve } = Promise.withResolvers<string>();
    const view = render(<App page={promise} />);
    const shown = () => [...view.container.querySelectorAll('p')].map((text) => text.textContent).join();

    if (isAfterFollow)
        openFrontPage();

    await act(async () => view.getByRole('button').click());
    expect(shown()).toBe(meanwhile);

    await act(async () => resolve('Front Page'));
    expect(shown()).toBe('Front Page');
});
