import { describe, expect, test } from 'bun:test';
import { findFeedLink } from '../../../src/lib/feed/discover';
import { readFixture } from '../../helpers/fixtures';

const PAGE = 'https://site.example/blog/';

// A page whose <head> holds `links`.
function page(links: string, body = '') {
    return `<!doctype html><html><head><title>Blog</title>${links}</head><body>${body}</body></html>`;
}

describe('findFeedLink', () => {
    test('a web page that links its feed (fixture) → the feed, made absolute', () => {
        expect(findFeedLink(new TextDecoder().decode(readFixture('odd/not-a-feed.html')), PAGE)).toBe('https://site.example/feed.xml');
    });

    test('relative, absolute and protocol-relative hrefs resolve against the page', () => {
        expect(findFeedLink(page('<link rel="alternate" type="application/rss+xml" href="feed/">'), PAGE)).toBe('https://site.example/blog/feed/');
        expect(findFeedLink(page('<link rel="alternate" type="application/rss+xml" href="https://feeds.example/x">'), PAGE)).toBe('https://feeds.example/x');
        expect(findFeedLink(page('<link rel="alternate" type="application/rss+xml" href="//cdn.example/rss">'), PAGE)).toBe('https://cdn.example/rss');
    });

    test('Atom counts; mixed case, extra rel words and a charset parameter are fine', () => {
        expect(findFeedLink(page('<link rel="alternate" type="application/atom+xml" href="/atom.xml">'), PAGE)).toBe('https://site.example/atom.xml');
        expect(findFeedLink(page('<LINK REL="Alternate Feed" TYPE="Application/RSS+XML; charset=utf-8" HREF="/rss">'), PAGE)).toBe('https://site.example/rss');
    });

    test('several feeds → the first one', () => {
        const links = '<link rel="alternate" type="application/rss+xml" href="/posts.xml"><link rel="alternate" type="application/rss+xml" href="/comments.xml">';

        expect(findFeedLink(page(links), PAGE)).toBe('https://site.example/posts.xml');
    });

    test('<base href> moves where relative links point', () => {
        expect(findFeedLink(page('<base href="https://other.example/a/"><link rel="alternate" type="application/rss+xml" href="rss">'), PAGE)).toBe('https://other.example/a/rss');
    });

    test('other link types, stylesheets and a JSON feed are skipped', () => {
        const links = '<link rel="stylesheet" href="/a.css"><link rel="alternate" hreflang="fr" href="/fr/"><link rel="alternate" type="application/feed+json" href="/feed.json">';

        expect(findFeedLink(page(links), PAGE)).toBeNull();
    });

    test('a javascript: or blank href is skipped and the next feed link is used', () => {
        const links = '<link rel="alternate" type="application/rss+xml" href="javascript:alert(1)"><link rel="alternate" type="application/rss+xml" href=" "><link rel="alternate" type="application/rss+xml" href="/ok.xml">';

        expect(findFeedLink(page(links), PAGE)).toBe('https://site.example/ok.xml');
    });

    test('a page with no feed link, or one only in the body → null', () => {
        expect(findFeedLink(page(''), PAGE)).toBeNull();
        expect(findFeedLink(page('', '<link rel="alternate" type="application/rss+xml" href="/feed.xml">'), PAGE)).toBeNull();
        expect(findFeedLink('<!doctype html><html><body><p>Hi</p></body></html>', PAGE)).toBeNull();
    });
});
