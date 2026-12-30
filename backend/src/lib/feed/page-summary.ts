// The summary an article's own page gives, from its description or its first paragraph; which articles get one is feeds.blurbs.ts's.

import { findLeadParagraph, findPageDescription } from './discover';
import { SUMMARY_MAX, withoutTitle } from './normalize';
import { excerpt } from './text';

// A description that only says who wrote it where ("A Blog post by Arm on Hugging Face").
const BYLINE_ONLY = /^An? [\p{L} -]{1,30} by .{1,60} on [^.]{1,40}\.?$/u;

// The site's name before or after the title ("Nature - …", "… | The Verge"). Not a colon after it: that starts a subtitle.
const SITE_NAME_AROUND = [/^[^-–—|:·]{1,30} [-–—|:·] /, / [-–—|·] [^-–—|:·]{1,30}$/];

/**
 * The summary an article's page gives: its description, without GitHub's stock sentence, as an excerpt. A description
 * that only says who wrote it where, or only repeats the title (alone or with the site's name), is no summary. One that
 * starts with the title is kept whole: the title is often the sentence's subject ("Gemini Titanium is our new model").
 *
 * @param pageHtml - The page, or its start, decoded.
 * @param title - The item's title.
 * @returns The summary, or null when the page gives none.
 */
export function pageBlurb(pageHtml: string, title: string): string | null {
    // GitHub's own sentence says nothing about the repository; what's before it does.
    const text = findPageDescription(pageHtml)?.replace(/ ?Contribute to \S+ development by creating an account on GitHub\.$/, '');

    if (!text || BYLINE_ONLY.test(text) || !withoutTitle(text, title) || SITE_NAME_AROUND.some((site) => !withoutTitle(text.replace(site, ''), title)))
        return null;

    return excerpt(text, SUMMARY_MAX) || null;
}

/**
 * The summary an article's page gives in its first real paragraph, as an excerpt; null when it has none or the
 * paragraph only repeats the title.
 *
 * @param pageHtml - The page, or its start, decoded.
 * @param title - The item's title.
 * @returns The summary, or null.
 */
export function pageLead(pageHtml: string, title: string): string | null {
    const lead = findLeadParagraph(pageHtml);

    return lead && withoutTitle(lead, title) ? excerpt(lead, SUMMARY_MAX) || null : null;
}
