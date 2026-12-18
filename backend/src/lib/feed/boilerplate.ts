// Text feeds add around an article rather than in it: their sign-offs, cross-post notes and "read more" links.

// The label of a link to the rest of the article ("Read Full Article", "Continue reading…"). Not a bare "Read more":
// Vercel's changelog puts one after whole entries, so it doesn't make an item a preview (a trailing one is still dropped).
export const READ_MORE_LABEL = /^(?:read (?:the )?(?:full|whole|rest of the|entire) (?:article|post|story)|read (?:the )?rest|continue reading|keep reading)\b|^more ?(?:…|\.\.\.)?$/i;

// A link to the article's comments ("Comments", "3 comments").
export const COMMENTS_LABEL = /^\d*\s*comments?$/i;

// Other "read more" labels a link block can carry at the end of an article ("[Read the full story at The Verge.]").
const MORE_LINK_LABEL = /^(?:read more|keep reading|more ?(?:…|\.\.\.)|\[(?:…|\.\.\.)\]|read the full (?:story|article) (?:at|on) .{1,80})\s*[.»›→]?$/i;

// WordPress's sign-off as the last sentence of a text: "The post … appeared first on …" (either word order), or
// "The article … appeared first on …" in WordPress's order only: "The article that first appeared on …" is prose.
// It starts the text or follows a sentence's end, so "I wrote the post" stays whole.
export const FOOTER_SENTENCE =
    /(?:^|(?<=[.!?…»\]] ))The (?:post (?:(?!The post ).){1,300}? (?:appeared first|first appeared)|article (?:(?!The article ).){1,300}? appeared first) on .{1,200}?\.?$/;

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
export const CLUTTER_LINE = /^(?:advertisement|sponsored|print(?: article)?(?: share)?|share(?: this(?: article| story)?)?|copy code(?:copied)?(?:use a different browser)?)$/i;
