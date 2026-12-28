// The six feature rows: their order, that their pictures stay pictures, and that what they claim is what the app does.

import { withDom } from '../../../helpers/dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test } from 'bun:test';
import { Features } from '../../../../src/app/(marketing)/_components/features';
import { spokenParts } from '../../../../src/app/(marketing)/_components/pictures/keyboard-picture';
import { ListPicture } from '../../../../src/app/(marketing)/_components/pictures/list-picture';
import { SAMPLE_VIEWS, sampleArticles } from '../../../../src/app/(marketing)/_data/sample-front-page';
import { READER_HOME } from '../../../../src/lib/routes';

withDom();

afterEach(() => void Reflect.deleteProperty(navigator, 'userAgentData'));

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

    // By name, not the elements themselves: printed in a failure, those bring the whole page along.
    test('keeps every picture out of reach and unread, but for the layout switcher that works', async () => {
        const { container } = await renderFeatures();
        const usable = pictures(container).map((picture) =>
            [...picture.querySelectorAll('a, button, input, select')].filter((control) => !control.closest('[inert]')).map((control) => control.textContent),
        );
        const unread = pictures(container).map((picture) => {
            const copy = picture.cloneNode(true) as Element;

            copy.querySelectorAll('[aria-hidden="true"]').forEach((hidden) => hidden.remove());

            return copy.getAttribute('aria-hidden') === 'true' ? '' : copy.textContent;
        });

        expect(usable).toEqual([[], ['List', 'Media', 'Cards'], [], [], [], []]);
        expect(unread).toEqual(['', 'ListMediaCards', '', '', '', '']);
    });

    test('the switcher changes the page under it, and says so', async () => {
        const { container } = await renderFeatures();
        const picture = pictures(container)[1]!;
        const shown = () => picture.querySelector<HTMLElement>('.landing-layouts > [data-shown] .article-list')?.dataset.layout;
        const said = () => picture.querySelector('[aria-live]')?.textContent;

        expect([shown(), said()]).toEqual(['cards', '']);

        fireEvent.click(screen.getByRole('radio', { name: 'List' }));
        expect([shown(), said()]).toEqual(['list', 'Shown as a quick list.']);

        fireEvent.keyDown(screen.getByRole('radio', { name: 'List' }), { key: 'ArrowRight' });
        expect([shown(), said()]).toEqual(['media', 'Shown as a list with pictures.']);
        expect(screen.getByRole('radio', { name: 'Media' }).getAttribute('aria-checked')).toBe('true');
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

describe('the stories a picture shows', () => {
    test('are the sample’s own, in the same order', async () => {
        const { container } = await renderFeatures();
        const inPicture = [...pictures(container)[0]!.querySelectorAll('.landing-page-picture')[0]!.querySelectorAll('.article-row h3')].map(titleOf);
        const inSample = SAMPLE_VIEWS.find((view) => view.key === 'cooking')!.articles.map((article) => article.title);

        expect(inPicture.length).toBeGreaterThan(3);
        expect(inPicture).toEqual(inSample.slice(0, inPicture.length));
    });

    test('says which layout is picked, for high contrast too', async () => {
        const { container } = await renderFeatures();
        const picked = [...container.querySelectorAll('.landing-toolbar')].map((toolbar) => [...toolbar.querySelectorAll('button:is([aria-pressed="true"], [aria-checked="true"]):not(.capsule)')].map((button) => button.textContent));

        expect(picked).toEqual([['Cards'], ['List']]);
    });
});

describe('the counts a picture shows', () => {
    test('match the articles beside them', async () => {
        const { container } = await renderFeatures();

        const pages = [...container.querySelectorAll('.landing-page-picture')].map((page) => ({
            says: page.querySelector('.landing-page-head')?.textContent.match(/(\d+) unread/)?.[1],
            shows: String([...page.querySelectorAll('.sr-only')].filter((words) => words.textContent === 'Unread, ').length),
        }));

        expect(pages).toEqual([{ says: '2', shows: '2' }, { says: '2', shows: '2' }, { says: '4', shows: '4' }]);
    });

    test('add up: a category’s feeds to the category, and All Items the same everywhere', async () => {
        const { container } = await renderFeatures();
        const inSidebar = [...container.querySelectorAll('.landing-sidebar [data-row-link]')].map((row) => [row.getAttribute('title'), Number(row.querySelector('.count-roll')?.textContent)]);
        const toolbars = [...container.querySelectorAll('.landing-toolbar')].map((toolbar) => toolbar.textContent.match(/Mark (\d+) as Read/)?.[1]);

        expect(inSidebar).toEqual([
            ['Front Page', 7],
            ['News', 3], ['Nearby Ledger', 3],
            ['Cooking', 2], ['Sunday Skillet', 1], ['Cranky Loaf', 1],
            ['Football', 2], ['Half Time', 1], ['Tap-In and Tea', 1],
        ]);
        expect(toolbars).toEqual(['7', '7']);
    });
});

describe('the search picture', () => {
    for (const [device, platform, keys] of [
        ['a Mac', 'macOS', '⌘K'],
        ['anything else', 'Linux', 'Ctrl K'],
    ] as const) {
        test(`names the keys the app uses on ${device}`, async () => {
            Object.defineProperty(navigator, 'userAgentData', { value: { platform }, configurable: true });

            const { container } = await renderFeatures();
            const tags = [...container.querySelectorAll('.landing-ways .landing-tag')].map((tag) => tag.textContent);

            expect(tags).toEqual(['Keyboard', keys, 'Screen reader']);
        });
    }
});

describe('what the rows say', () => {
    test('a feature that needs an account says so', async () => {
        await renderFeatures();

        const lineUnder = (title: string) => screen.getByRole('heading', { level: 3, name: title }).nextElementSibling?.textContent;

        expect(lineUnder('Every Feed in Its Place')).toContain('With an account');
        expect(lineUnder('Just Toss Us a Link')).toStartWith('With an account');
    });

    test('each picture leads with its own story, but for the reader’s: that opens the first picture’s', async () => {
        const { container } = await renderFeatures();
        const leads = pictures(container).map((picture) => titleOf(picture.querySelector('.article-row h3, article h3, h3')!));

        expect(leads).toHaveLength(6);
        expect(leads[2]).toBe(leads[0]!);
        expect(new Set(leads).size).toBe(5);
    });
});

// Row 5 says what a screen reader says for a list's first article. This reads it off the shipped row.
describe('spokenParts', () => {
    test('are what the shipped row gives a screen reader, in its order', () => {
        const [article] = sampleArticles(['stock']);
        const { container } = render(<ListPicture articles={[article!]} unread={1} byline="feed-and-category" />);
        const row = container.querySelector('li')!;

        row.querySelectorAll('[aria-hidden="true"]').forEach((hidden) => hidden.remove());

        const heard = row.textContent.replace(/\s+/g, ' ');
        const places = spokenParts(article!).map((part) => heard.indexOf(part.words));

        expect(places.filter((place) => place < 0)).toEqual([]);
        expect(places).toEqual(places.toSorted((a, b) => a - b));
    });
});

// Less what a row says only to a screen reader, and the bold copy that keeps an unread title's width.
function titleOf(heading: Element): string {
    const copy = heading.cloneNode(true) as Element;

    copy.querySelectorAll('.sr-only, [aria-hidden="true"]').forEach((extra) => extra.remove());

    return copy.textContent;
}

// The pictures come in with their own script (when-near.tsx), so the page is whole a moment after it renders.
async function renderFeatures() {
    const view = render(<Features />);

    await waitFor(() => expect(view.container.querySelectorAll('.landing-far')).toHaveLength(0), { timeout: 4000 });

    return view;
}
