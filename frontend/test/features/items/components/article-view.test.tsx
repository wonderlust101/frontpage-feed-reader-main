// ArticleView and its slots: the byline with the article's menu, the facts in the margin, and the end of a preview-only article.

import { withDom } from '../../../helpers/dom';
import { render, screen } from '@testing-library/react';
import { afterAll, beforeAll, describe, expect, setSystemTime, test } from 'bun:test';
import { createRef, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { ArticleEnd, ArticleFacts, ArticleView, ArticleViewByline, LinkOnlyNotice } from '../../../../src/features/items/components/article-view';
import { readerFeedHref } from '../../../../src/lib/routes';

withDom();

const URL_ = 'https://www.theverge.com/2026/12/4/variable-fonts';
const FEED = { id: 'f1', title: 'The Verge', iconUrl: null };
// Local noon, so 45 minutes back is still today in any zone: the facts say "45 min ago", never "yesterday".
const NOW = new Date(2026, 11, 4, 12, 0, 0);
const PUBLISHED = new Date(NOW.getTime() - 45 * 60_000).toISOString();

beforeAll(() => setSystemTime(NOW));
afterAll(() => setSystemTime());

interface ArticleOptions {
    url?: string | null;
    hasFullContent?: boolean;
    facts?: ReactNode;
}

function renderArticle({ url = URL_, hasFullContent = false, facts }: ArticleOptions) {
    return render(
        <ArticleView
            titleRef={createRef()}
            title="Variable fonts are rewriting how we read on screens"
            byline={<ArticleViewByline feed={FEED} feedHref={readerFeedHref(FEED.id)} color="var(--color-field-coral)" author="Jane Doe" />}
            facts={facts}
            end={<ArticleEnd feedTitle="The Verge" url={url} hasFullContent={hasFullContent} />}
        >
            <p>Typography on the web has spent a decade borrowing from print.</p>
        </ArticleView>,
    );
}

describe('ArticleView', () => {
    // What follows the article on its page (a guest's account offer): in the reading column, not part of the article.
    test('`after` sits beside the <article>, after it, never inside', () => {
        render(
            <ArticleView title="Variable fonts" byline={null} end={<p>The end</p>} after={<p>After the article</p>}>
                <p>Body</p>
            </ArticleView>,
        );

        const after = screen.getByText('After the article');
        const article = screen.getByText('The end').closest('article');

        expect(after.closest('article')).toBeNull();
        expect(after.parentElement?.parentElement === article?.parentElement).toBeTrue();
        expect(article!.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });
});

describe('ArticleViewByline', () => {
    test('keeps “By” in one piece with the author, however narrow the column', () => {
        renderArticle({});

        const author = screen.getByText('Jane Doe').parentElement!;

        expect(author.textContent).toBe('· By Jane Doe');
        expect(author.className).toContain('inline-block');
    });
});

describe('LinkOnlyNotice', () => {
    test('says where the article is and opens it there: a heading and the primary button, nothing about the feed', () => {
        const { container } = render(<LinkOnlyNotice url="https://www.cockroachlabs.com/blog/v26" />);
        const button = screen.getByRole('link', { name: 'Read It There (opens in new tab)' });

        expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('This Article Is on cockroachlabs.com');
        expect([button.getAttribute('href'), button.getAttribute('target'), button.getAttribute('rel')]).toEqual([
            'https://www.cockroachlabs.com/blog/v26',
            '_blank',
            'noopener noreferrer',
        ]);
        expect(button.className).toContain('bg-field-lemon');
        expect(button.querySelector('svg.lucide-external-link') !== null).toBe(true);
        expect(container.textContent).not.toContain('sends');
        expect(container.querySelector('hr, [class*="border-t"]')).toBeNull();
    });

    test.each([null, 'javascript:alert(1)', 'https://'])('with no usable address (%p): "No link to the original", and no button', (url) => {
        const { container } = render(<LinkOnlyNotice url={url} />);

        expect(container.textContent).toBe('No link to the original');
        expect(screen.queryByRole('link')).toBeNull();
    });
});

describe('ArticleView', () => {
    test('the title is the page heading, focusable from code only', () => {
        renderArticle({});

        const title = screen.getByRole('heading', { level: 1 });

        expect(title.textContent).toBe('Variable fonts are rewriting how we read on screens');
        expect(title.getAttribute('tabindex')).toBe('-1');
    });

    test('without a ref (a loading screen) the title is not focusable', () => {
        render(
            <ArticleView title="Loading" byline={null}>
                <p />
            </ArticleView>,
        );

        expect(screen.getByRole('heading', { level: 1 }).hasAttribute('tabindex')).toBe(false);
    });

    test('the byline links the feed to the page it is given', () => {
        render(<ArticleViewByline feed={FEED} feedHref={readerFeedHref('elsewhere')} color="var(--color-field-coral)" author={null} />);

        expect(screen.getByRole('link', { name: 'The Verge' }).getAttribute('href')).toBe('/feed/elsewhere');
    });

    // The article's ⋯ lives in the reader's bars (FR-17): the byline carries no button.
    test('the byline links the feed to its page and carries no menu, with no Postmark', () => {
        renderArticle({ hasFullContent: true });

        expect(screen.getByRole('link', { name: 'The Verge' }).getAttribute('href')).toBe('/feed/f1');
        expect(screen.queryByRole('button')).toBeNull();
        expect(screen.queryByRole('link', { name: /Open Original/ })).toBeNull();
        expect(screen.getByText('Jane Doe')).toBeTruthy();
        // The name appears once: no domain beside it.
        expect(screen.queryByText(/theverge\.com/)).toBeNull();
    });

    test('preview-only article ends with the note and Read the rest on theverge.com', () => {
        renderArticle({});

        expect(screen.getByText('The Verge only sends the start of this article.')).toBeTruthy();

        const rest = screen.getByRole('link', { name: /^Read the Rest on theverge\.com/ });

        expect(rest.getAttribute('href')).toBe(URL_);
        expect(rest.getAttribute('target')).toBe('_blank');
    });

    test("the preview note drops its rule when the feed's own closing rule is just above", () => {
        renderArticle({ hasFullContent: false });

        const note = screen.getByText('The Verge only sends the start of this article.').parentElement!;

        expect(note.className).toContain(':border-t-0');
        expect(note.className).toContain(':pt-0');
    });

    test('a full article has no note and no Read the rest', () => {
        renderArticle({ hasFullContent: true });

        expect(screen.queryByText(/only sends the start/)).toBeNull();
        expect(screen.queryByRole('link', { name: /Read the rest/ })).toBeNull();
    });

    test('no link: no Read the rest', () => {
        renderArticle({ url: null });

        expect(screen.queryByRole('link', { name: /Read the rest/ })).toBeNull();
    });

    test('an unsafe link counts as no link', () => {
        renderArticle({ url: 'javascript:alert(1)' });

        expect(screen.queryByRole('link', { name: /Read the rest/ })).toBeNull();
    });

    test('facts show Published, Updated only when present, and the Reading time in minutes', () => {
        const { rerender } = render(<ArticleFacts publishedAt={PUBLISHED} sortAt={PUBLISHED} updatedAt={null} readingMinutes={6} />);

        expect(screen.getByText('Published')).toBeTruthy();
        expect(screen.getByText('45 min ago')).toBeTruthy();
        expect(screen.queryByText('Updated')).toBeNull();
        expect(screen.getByText('Reading time')).toBeTruthy();
        expect(screen.getByText('6 min')).toBeTruthy();
        expect(screen.queryByText('Length')).toBeNull();

        rerender(<ArticleFacts publishedAt={PUBLISHED} sortAt={PUBLISHED} updatedAt={new Date().toISOString()} readingMinutes={0} />);

        expect(screen.getByText('Updated')).toBeTruthy();
        expect(screen.getByText('1 min')).toBeTruthy();
    });

    test('Updated hides when it matches the shown date, within a minute', () => {
        const thirtySecondsLater = new Date(Date.parse(PUBLISHED) + 30_000).toISOString();
        const { rerender, container } = render(<ArticleFacts publishedAt={PUBLISHED} sortAt={PUBLISHED} updatedAt={PUBLISHED} readingMinutes={6} />);

        expect(screen.queryByText('Updated')).toBeNull();

        rerender(<ArticleFacts publishedAt={PUBLISHED} sortAt={PUBLISHED} updatedAt={thirtySecondsLater} readingMinutes={6} />);
        expect(screen.queryByText('Updated')).toBeNull();

        rerender(<ArticleFacts form="line" publishedAt={PUBLISHED} sortAt={PUBLISHED} updatedAt={thirtySecondsLater} readingMinutes={6} />);
        expect(container.textContent).not.toContain('Updated');
    });

    test('Updated compares with First seen when there is no published date', () => {
        render(<ArticleFacts publishedAt={null} sortAt={PUBLISHED} updatedAt={PUBLISHED} readingMinutes={6} />);

        expect(screen.getByText('First seen')).toBeTruthy();
        expect(screen.queryByText('Updated')).toBeNull();
    });

    test('without a published date the facts show the first-seen time, named so', () => {
        render(<ArticleFacts publishedAt={null} sortAt={PUBLISHED} updatedAt={null} readingMinutes={6} />);

        expect(screen.getByText('First seen')).toBeTruthy();
        expect(screen.queryByText('Published')).toBeNull();
        expect(screen.getByText('45 min ago')).toBeTruthy();
    });

    test('the one-line form says it all on one line under the byline: when, Updated and N min read', () => {
        const { container } = render(<ArticleFacts form="line" publishedAt={PUBLISHED} sortAt={PUBLISHED} updatedAt={new Date().toISOString()} readingMinutes={6} />);
        const line = container.firstElementChild as HTMLElement;

        expect(line.tagName).toBe('P');
        expect(line.textContent).toStartWith('45 min ago');
        expect(line.textContent).toContain('Updated');
        expect(line.textContent).toEndWith('6 min read');
    });

    // A dot alone at a line's end reads as a mistake, so each one is held to what follows it.
    test('every dot of the one-line form stays with the words after it, the author’s too', () => {
        const { container } = render(<ArticleFacts form="line" publishedAt={PUBLISHED} sortAt={PUBLISHED} updatedAt={new Date().toISOString()} readingMinutes={6} author="Jane Doe" />);

        expect(screen.getByText('Jane Doe').parentElement!.textContent).toBe('By Jane Doe ');
        expect(screen.getByText(/6 min read/).textContent).toMatch(/^·\s+6 min read$/);
        expect(screen.getByText(/6 min read/).className).toContain('whitespace-nowrap');
        // The two between words hold on by a space that doesn't break.
        expect(container.textContent!.match(/·\u00a0/g)).toHaveLength(2);
    });

    // happy-dom lays nothing out: what the clip takes is measured in a browser, this holds the parts it needs together.
    test('a line that starts after a long author starts without the dot, which stands in the room the clip takes there', () => {
        const { container } = render(<ArticleFacts form="line" publishedAt={PUBLISHED} sortAt={PUBLISHED} updatedAt={null} readingMinutes={6} author="Jane Doe" />);
        const line = container.querySelector('p')!;
        const [author, facts] = line.firstElementChild!.children;

        expect(line.className).toContain('overflow-x-clip');
        expect(line.firstElementChild!.className).toContain('-ml-[0.52em]');
        expect([author, facts].every((half) => half!.className.includes('pl-[0.52em]'))).toBe(true);
        expect(facts!.firstElementChild!.textContent).toBe('· ');
        expect(facts!.firstElementChild!.className).toContain('absolute left-0');
    });

    test('without a reading time (only the opening was sent) neither form names one', () => {
        const facts = { publishedAt: PUBLISHED, sortAt: PUBLISHED, updatedAt: null, readingMinutes: null };
        const { rerender, container } = render(<ArticleFacts {...facts} />);

        expect(screen.getByText('45 min ago')).toBeTruthy();
        expect(screen.queryByText('Reading time')).toBeNull();

        rerender(<ArticleFacts form="line" {...facts} />);

        expect(container.textContent).toStartWith('45 min ago');
        expect(container.textContent).not.toContain('read');
    });

    test('the one-line form names a first-seen time so', () => {
        const { container } = render(<ArticleFacts form="line" publishedAt={null} sortAt={PUBLISHED} updatedAt={null} readingMinutes={6} />);

        expect(container.textContent).toStartWith('First seen 45 min ago');
        expect(container.textContent).not.toContain('Updated');
    });

    test('a byline without its menu (loading) keeps the menu\'s height, so every byline is the same height', () => {
        const { container } = render(<ArticleViewByline feed={FEED} feedHref={readerFeedHref(FEED.id)} color="var(--color-field-coral)" author={null} />);
        const row = container.firstElementChild as HTMLElement;

        expect(row.className).toContain('min-h-[42px]');
        expect(row.className).toContain('pointer-coarse:min-h-11');
    });

    test('a loading byline (no feed yet) draws ghosts in the same row, with no feed link', () => {
        const { container } = render(<ArticleViewByline feed={null} feedHref={undefined} color="var(--color-field-coral)" author={null} facts={<span>facts</span>} />);

        expect(screen.queryByRole('link')).toBeNull();
        expect((container.firstElementChild as HTMLElement).className).toContain('min-h-[42px]');
        expect(container.querySelectorAll('.ghost-bar')).toHaveLength(2);
        expect(screen.getByText('facts')).toBeTruthy();
    });

    // Without Updated the line's longest form fits one line in any column from 36em, so only Updated keeps a second.
    test("the server's facts keep the lines the times fill in: three in the margin, two in a wide line only with Updated", () => {
        const list = renderToString(<ArticleFacts publishedAt={PUBLISHED} sortAt={PUBLISHED} updatedAt={null} readingMinutes={6} />);
        const line = renderToString(<ArticleFacts form="line" publishedAt={PUBLISHED} sortAt={PUBLISHED} updatedAt={null} readingMinutes={6} />);
        const updated = new Date(Date.parse(PUBLISHED) + 3_600_000).toISOString();
        const withUpdated = renderToString(<ArticleFacts form="line" publishedAt={PUBLISHED} sortAt={PUBLISHED} updatedAt={updated} readingMinutes={6} />);

        expect(list).not.toContain('45 min ago');
        expect(list).toContain('min-h-[3lh]');
        expect(line).not.toContain('45 min ago');
        expect(line).not.toContain('@min-[36em]:min-h-[2lh]');
        expect(withUpdated).toContain('@min-[36em]:min-h-[2lh]');
    });

    // Back sits at the page frame's left edge, clear of the article column (owner), where the docked bar keeps it;
    // the columns start below it, so the margin is still level with the title.
    test('the lead sits above the columns, at the frame\'s left edge, outside the article', () => {
        const { container } = render(
            <ArticleView title="A title" byline={null} lead={<nav aria-label="Back row">Back</nav>}>
                <p>Body</p>
            </ArticleView>,
        );
        const lead = screen.getByRole('navigation', { name: 'Back row' });
        const columns = container.querySelector('.reader-text')!;

        expect(lead.closest('article')).toBeNull();
        expect(columns.contains(lead)).toBe(false);
        expect(lead.parentElement!.nextElementSibling).toBe(columns);
        expect(container.querySelector('article')!.parentElement!.firstElementChild).toBe(container.querySelector('article'));
    });

    test('inside another page the title takes a lower heading level', () => {
        render(
            <ArticleView titleAs="h4" title="A sample" byline={null}>
                <p>Body</p>
            </ArticleView>,
        );

        expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
        expect(screen.getByRole('heading', { level: 4 }).textContent).toBe('A sample');
    });
});
