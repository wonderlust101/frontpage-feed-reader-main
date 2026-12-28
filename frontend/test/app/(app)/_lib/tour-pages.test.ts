// Which page of the tour an address is, and the story the tour opens to go on to an article.

import '../../../helpers/dom';
import { afterEach, expect, test } from 'bun:test';
import { firstStory, tipPageAt, tourPageAt } from '../../../../src/app/(app)/_lib/tour-pages';

afterEach(() => document.body.replaceChildren());

test.each([
    ['/all', 'front-page'],
    ['/all/x7Kp2mQa', 'article'],
    ['/category/design/x7Kp2mQa', 'article'],
    ['/feed/css-tricks/x7Kp2mQa', 'article'],
    ['/category/design', null],
    ['/discover/css-tricks/x7Kp2mQa', null],
    ['/settings/subscriptions', 'subscriptions'],
    ['/discover', 'discover'],
    ['/settings', null],
])('%s is %p', (pathname, page) => {
    expect(tourPageAt(pathname)).toBe(page as never);
});

test.each([
    ['/discover', 'discover'],
    ['/category/science', 'category'],
    ['/category/uncategorized', 'category'],
    ['/feed/css-tricks', 'feed'],
    ['/feed/css-tricks/x7Kp2mQa', null],
    ['/discover/css-tricks/x7Kp2mQa', null],
    ['/all', null],
    ['/settings/subscriptions', null],
])('%s has the tip of %p', (pathname, page) => {
    expect(tipPageAt(pathname)).toBe(page as never);
});

test('the first story is the first one that shows and opens in the app, not on its own site', () => {
    const story = (href: string) => `<article><h3><a href="${href}">Story</a></h3></article>`;

    document.body.innerHTML = `
        <main>
            <div style="display: none"><div data-layout="list">${story('/all/kept-hidden')}</div></div>
            <div data-layout="list">${story('https://example.test/post')}${story('/all/first')}${story('/all/second')}</div>
        </main>`;
    expect(firstStory()?.getAttribute('href')).toBe('/all/first');

    document.querySelector('main')!.innerHTML = '<p>Nothing to read yet</p>';
    expect(firstStory()).toBeNull();
});
