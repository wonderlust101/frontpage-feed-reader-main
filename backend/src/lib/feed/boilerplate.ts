// Text feeds add around an article rather than in it: their sign-offs, cross-post notes and "read more" links.

// The label of a link to the rest of the article ("Read Full Article", "Continue reading…"). Not a bare "Read more":
// Vercel's changelog puts one after whole entries, so it doesn't make an item a preview (a trailing one is still dropped).
export const READ_MORE_LABEL =
    /^(?:read (?:the )?(?:full|whole|rest of the|entire) (?:article|post|story)|read (?:the )?rest|continue reading|keep reading)\b|^more ?(?:…|\.\.\.)?$/i;

// A link to the article's comments ("Comments", "3 comments").
export const COMMENTS_LABEL = /^\d*\s*comments?$/i;

// Other "read more" labels a link block can carry at the end of an article ("[Read the full story at The Verge.]").
const MORE_LINK_LABEL = /^(?:read more|keep reading|more ?(?:…|\.\.\.)|\[(?:…|\.\.\.)\]|read the full (?:story|article) (?:at|on) .{1,80})\s*[.»›→]?$/i;

// WordPress's sign-off as the last sentence of a text: "The post … appeared first on …" (either word order), or
// "The article … appeared first on …" in WordPress's order only: "The article that first appeared on …" is prose.
// It starts the text or follows a sentence's end, so "I wrote the post" stays whole.
export const FOOTER_SENTENCE =
    /(?:^|(?<=[.!?…»\]] ))The (?:post (?:(?!The post ).){1,300}? (?:appeared first|first appeared)|article (?:(?!The article ).){1,300}? appeared first) on .{1,200}?\.?$/;

// Notices a feed puts before the summary, each matched at the start of its text and dropped up to its sentence end.
export const SUMMARY_NOTICES: readonly RegExp[] = [
    // A spoiler notice: "SPOILER ALERT: This post spoils …" (Deadline), "The following story contains details from …" (Variety).
    /^(?:SPOILER ALERT:\s*)?(?:This|The following) (?:article|story|post|piece|review|recap|interview) (?:spoils|(?:contains|includes) (?:(?:major|minor|mild|some) )?(?:spoilers|plot details))[^.!?]{0,200}[.!?]\s*/i,
    // "This article contains details about the new pricing" is a summary: only "The following …" announces them.
    /^(?:SPOILER ALERT:\s*)?The following (?:article|story|post|piece|review|recap|interview) (?:contains|includes) details (?:from|about)[^.!?]{0,200}[.!?]\s*/i,
    // The Guardian's closed live blog, and the label of the link to its report.
    /^This live blog is (?:now )?closed\.\s*(?:Full (?:report|story):\s*)?/i,
    // A newsletter's label for what follows ("In this week’s newsletter:", the Guardian).
    /^In (?:today|this week)['’]s (?:newsletter|edition):\s*/i,
    // A newsletter's intro: "This is today’s edition of The Download, our weekday newsletter …" (MIT Technology Review).
    /^This is (?:today['’]s edition of )?[^.!?]{1,80}, (?:our|a) (?:[\w’'-]+,? ){0,3}[Nn]ewsletter\b[^.!?]{0,200}[.!?]\s*/,
    // "Welcome to AI Decoded, our weekly newsletter …" (Fast Company).
    /^Welcome to [^.!?]{1,80}?\b[Nn]ewsletter\b[^.!?]{0,200}[.!?]\s*/,
    // A byline up to its date: "Written by Jane Doe, … date: Friday, Dec. 11, 2026" (NASA). No date nearby, nothing goes.
    // It stops at a sentence end ("Ph.D. student" isn't one), and a date the sentence goes on from isn't the byline's.
    /^Written by (?:[^\n.!?]|\.(?! \p{Lu})){1,160}?\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.? \d{1,2}, \d{4}(?![\d,])\s*/u,
];

// Words that make an italic opening paragraph an editor's note: a newsletter intro, a cross-post note, a disclaimer.
export const NOTE_WORDS =
    /\b(?:newsletters?|sign(?:ing)? up|subscribe|first appeared|originally (?:appeared|published)|disclaimer|affiliate|compensation|sponsored|spoilers?)\b/i;

// A block of a feed's own sign-off, matched against the block's whole text.
export const FOOTER_BLOCKS: readonly RegExp[] = [
    /^The (?:post .{1,300} (?:appeared first|first appeared)|article .{1,300} appeared first) on .{1,200}$/,
    // MacRumors: the title in quotes, then the forum link.
    /^This (?:article|story|post), .{1,300} (?:appeared first|first appeared) on .{1,200}$/,
    /^This (?:story|article|post) (?:was )?(?:originally )?(?:published|featured|appeared) (?:by|on|in|at) .{1,200}$/i,
    /^Originally (?:published|reported) (?:on|at|by|in) .{1,200}$/i,
    /^.{1,160} was originally published in .{1,100} on Medium, where people are continuing the conversation.{0,160}$/,
    /^Tags?: .{1,300}$/,
    /^Discuss this article in our forums\.?$/i,
    COMMENTS_LABEL,
];

/**
 * Whether a link's text sends the reader to the rest of the article ("Read more", "Continue reading…", "[Read the
 * full story at The Verge.]").
 *
 * @param text - The link's text.
 * @returns True for a "read more" label.
 */
export function isReadMoreLabel(text: string): boolean {
    const label = text.trim();
    const unbracketed = label.replace(/^\[(.*)\]$/, '$1').trim();

    return READ_MORE_LABEL.test(label) || MORE_LINK_LABEL.test(label) || MORE_LINK_LABEL.test(unbracketed);
}

// A block whose whole text is a page control or an ad label ("Advertisement", "Print article Share", a code block's
// "Copy CodeCopiedUse a different Browser").
export const CLUTTER_LINE =
    /^(?:advertisement|sponsored|print(?: article)?(?: share)?|share(?: this(?: article| story)?)?|copy code(?:copied)?(?:use a different browser)?)$/i;

// A line that is only a byline: "By Marianne Lavelle", "By Lee Hedgepeth and Jane Doe.".
export const BYLINE_LINE = /^[Bb]y \p{Lu}[\p{L}'’-]{1,30}(?:,? (?:and |& )?\p{Lu}[\p{L}.'’-]{1,30}){1,5}\.?$/u;

// A line that is only a journal's dateline: "Nature, Published online: 17 December 2026; doi:…".
export const DATELINE_LINE = /^[^;]{1,60}, Published online: [^;]{1,40}; doi:\S+\.?$/;

// Classes of blocks a page's theme or plugins add to the article: sharing buttons, related posts, newsletter forms,
// KaTeX's hidden MathML copy (the shown formula is in katex-html), recipe-card buttons and screen-reader-only text.
const CLUTTER_CLASSES = new Set([
    'sharedaddy',
    'sd-sharing-enabled',
    'addtoany_share_save_container',
    'social-share',
    'share-buttons',
    'jp-relatedposts',
    'yarpp-related',
    'related-posts',
    'newsletter-signup',
    'katex-mathml',
    'wprm-recipe-print',
    'wprm-recipe-pin',
    'wprm-recipe-jump',
    'wprm-recipe-add-to-collection',
    'tasty-recipes-buttons',
    'screen-reader-text',
]);

// A block with a clutter class but more text than this is a theme wrapping the article, so it stays.
export const CLUTTER_MAX_TEXT = 2_000;

/**
 * Whether an element's classes mark it as a theme's clutter (sharing buttons, related posts, …), by whole class name.
 *
 * @param classAttribute - The element's class attribute.
 * @returns True for a clutter class.
 */
export function hasClutterClass(classAttribute: string | undefined): boolean {
    return (classAttribute?.split(/\s+/) ?? []).some((name) => CLUTTER_CLASSES.has(name));
}
