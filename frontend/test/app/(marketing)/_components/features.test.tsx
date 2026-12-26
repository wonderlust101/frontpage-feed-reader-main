// The six feature rows: their order, that their pictures stay pictures, and that what they claim is what the app does.

import { withDom } from '../../../helpers/dom';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import { Features } from '../../../../src/app/(marketing)/_components/features';
import { spokenParts } from '../../../../src/app/(marketing)/_components/pictures/keyboard-picture';
import { ListPicture } from '../../../../src/app/(marketing)/_components/pictures/list-picture';
import { sampleArticles } from '../../../../src/app/(marketing)/_data/sample-front-page';
import { READER_HOME } from '../../../../src/lib/routes';

withDom();

const pictures = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>('.landing-picture')];

describe('Features', () => {
    test('shows six rows, in the agreed order', async () => {
        await renderFeatures();

        const rows = screen.getAllByRole('heading', { level: 3 }).filter((heading) => !heading.closest('[inert]'));

        expect(rows.map((heading) => heading.textContent)).toEqual([
            'Every Feed in Its Place',
            'List Person or Card Person?',
            'Get Comfy and Read',
            'Kind to Your Eyes at 2 AM',
            'Mouse Optional',
            'Just Toss Us a Link',
        ]);
    });

    test('keeps every picture out of reach and unread', async () => {
        const { container } = await renderFeatures();

        expect(pictures(container)).toHaveLength(6);
        expect(pictures(container).filter((picture) => !picture.inert || picture.getAttribute('aria-hidden') !== 'true')).toEqual([]);
    });

    test('links its pictures to the reader alone, so none makes the browser fetch another page', async () => {
        const { container } = await renderFeatures();
        const hrefs = pictures(container).flatMap((picture) => [...picture.querySelectorAll('a')].map((link) => link.getAttribute('href')));

        expect([...new Set(hrefs)]).toEqual([READER_HOME]);
    });

    test('never repeats an id', async () => {
        const { container } = await renderFeatures();
        const ids = [...container.querySelectorAll('[id]')].map((element) => element.id);

        expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([]);
    });

    test('says no em dash', async () => {
        const { container } = await renderFeatures();

        expect(container.textContent).not.toContain('—');
    });
});

describe('the counts a picture shows', () => {
    test('match the articles beside them', async () => {
        const { container } = await renderFeatures();

        const pages = [...container.querySelectorAll('.landing-page-picture')].map((page) => ({
            says: page.querySelector('.landing-page-head')?.textContent.match(/(\d+) unread/)?.[1],
            shows: String([...page.querySelectorAll('.sr-only')].filter((words) => words.textContent === 'Unread, ').length),
        }));

        expect(pages).toEqual([{ says: '2', shows: '2' }, { says: '2', shows: '2' }, { says: '6', shows: '6' }]);
    });
});

// Row 5 shows the words a screen reader gets for a list's articles. This reads them off the shipped row.
describe('spokenParts', () => {
    test('are what the shipped row gives a screen reader, in its order', () => {
        const articles = sampleArticles(['stock']);
        const { container } = render(<ListPicture articles={articles} unread={1} byline="feed-and-category" />);
        const row = container.querySelector('li')!;

        row.querySelectorAll('[aria-hidden="true"]').forEach((hidden) => hidden.remove());
        row.querySelectorAll('[aria-label]').forEach((named) => named.replaceChildren(named.getAttribute('aria-label')!));

        const heard = row.textContent.replace(/\s+/g, ' ');
        const said = spokenParts(articles[0]!).map((part) => part.words.replace(/…$/, ''));
        const places = said.map((words) => heard.indexOf(words));

        expect(places.filter((place) => place < 0)).toEqual([]);
        expect(places).toEqual(places.toSorted((a, b) => a - b));
    });
});

// The pictures come in with their own script (when-near.tsx), so the page is whole a moment after it renders.
async function renderFeatures() {
    const view = render(<Features />);

    await waitFor(() => expect(view.container.querySelectorAll('.landing-far')).toHaveLength(0), { timeout: 4000 });

    return view;
}
