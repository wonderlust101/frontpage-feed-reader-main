import { escapeHtml, type Email } from './email';

/** The sticker band image at the top of an email, one per email (frontend/public/brand/email/<art>.png). */
export type EmailArt = 'band-code' | 'band-reset' | 'band-changed' | 'band-deleted';

/** One piece of an email's content, in reading order. */
export type EmailBlock =
    /** `link` turns those words of the text into a link (in the plain text, the URL goes on the next line). */
    | { kind: 'text'; text: string; link?: EmailLink }
    /** A short question that heads the blocks after it, e.g. "Wasn't you?". */
    | { kind: 'question'; text: string }
    /** Things to do in order, as a numbered list. */
    | { kind: 'steps'; items: string[] }
    | { kind: 'code'; code: string; caption: string }
    | { kind: 'button'; label: string; url: string; look: 'primary' | 'secondary' }
    /** `lead` is a bold question in front of the text, e.g. "Didn't ask for this?". */
    | { kind: 'note'; lead?: string; text: string; link?: EmailLink }
    /** Fine print with a button's URL written out, for when the button fails; HTML only (the plain text has the URL). */
    | { kind: 'backup'; url: string };

/** Some words of a text or note block that link somewhere. */
export interface EmailLink { words: string; url: string }

/** What an email says; renderEmail decides how it looks. */
export interface EmailContent {
    to: string;
    /** Shown in the footer beside the address; '' shows the address alone (see displayName). */
    recipientName: string;
    subject: string;
    /** The preview line inboxes show under the subject. */
    preheader: string;
    heading: string;
    art: EmailArt;
    blocks: EmailBlock[];
    /** What the address is, after "Sent to …,"; defaults to "the address on your Frontpage account". */
    addressNote?: string;
}

const FONT = `-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif`;
const LEMON = '#ffd000';
const INK = '#0a0a0a';
const INK_2 = '#333333';
const META = '#575757';
const RULE = '#e2e2e2';
const SHEET = '#efefef';
const DESK = '#e7e7e7';
const PAPER = '#f7f7f2';
const LILAC = '#c085fe';
// Enough invisible characters after the preheader that inboxes don't fill the preview with the body.
const PREHEADER_PADDING = '&#8204;&nbsp;'.repeat(90);
const WRAP = 'overflow-wrap:anywhere;word-break:break-word;';
// Wider than the usual 600 for desktop, but body lines stay near 75 characters.
const SHEET_MAX = 680;
// The band fills the sheet inside its 2px left and 5px right borders; Outlook takes the width attribute literally.
const BAND_WIDTH = SHEET_MAX - 7;
const DEFAULT_ADDRESS_NOTE = 'the address on your Frontpage account';
// What an inbox turns into a link by itself: "https://…", "www.…" or "evil.example". Not "J.R.R. Tolkien" or "Dr. Ada".
const LINK_LIKE = /:\/\/|www\.|[\p{L}\p{N}]\.\p{L}{2,}/iu;

// Phone sizes are the base (clients that drop <style> get them); the queries widen desktop and tighten small phones.
// Light only: Apple Mail keeps it light in dark mode; the Gmail app and Outlook.com recolour anyway (accepted).
const STYLES = `
:root { color-scheme: light only; supported-color-schemes: light only; }
@media (min-width: 640px) { .fp-desk { padding: 32px !important; } .fp-cell { padding: 32px !important; } .fp-btn { width: auto !important; } }
@media (max-width: 359px) { .fp-desk { padding: 8px !important; } .fp-cell { padding: 16px !important; } .fp-btn a { padding-left: 12px !important; padding-right: 12px !important; } }`;

/**
 * Builds an email in Frontpage's branded layout (sticker band, slab sheet, footer) as HTML and plain text from the
 * same content, so the two never drift apart. Every inserted value is escaped.
 *
 * @param content - What the email says.
 * @param siteUrl - The website the images and the footer link come from, e.g. "https://www.readfrontpage.com".
 * @returns The email to send.
 */
export function renderEmail(content: EmailContent, siteUrl: string): Email {
    return {
        to: content.to,
        subject: content.subject,
        text: renderText(content, siteUrl),
        html: renderHtml(content, siteUrl),
    };
}

/**
 * The name an email may show: only a verified reader's, because anyone can sign up with someone else's address and
 * choose a name that reads like a message from us. Nor one with a web address in it: a thief could rename the account
 * to put their own link in our email.
 *
 * @param user - The reader's name and whether their email is verified.
 * @returns The trimmed name, or '' when it must not be shown.
 */
export function displayName(user: { name: string; emailVerified: boolean }): string {
    return user.emailVerified && !LINK_LIKE.test(user.name) ? user.name.trim() : '';
}

/**
 * Joins a paragraph's last two words with a no-break space, so no line ends with one word alone.
 *
 * @param html - Escaped text.
 * @returns The same text.
 */
function tieLastWord(html: string): string {
    return html.replace(/ ([^ ]+)$/, '&nbsp;$1');
}

/**
 * The site as readers see it, e.g. "readfrontpage.com", for the footer link and the trust line.
 *
 * @param siteUrl - The website.
 * @returns Its host without "www.".
 */
function siteName(siteUrl: string): string {
    return new URL(siteUrl).host.replace(/^www\./, '');
}

/**
 * The footer's trust line: where a code or password belongs, so a reader can spot a fake.
 *
 * @param siteUrl - The website.
 * @returns The sentence, unescaped.
 */
function trustLine(siteUrl: string): string {
    return `Only enter your password or a code on ${siteName(siteUrl)}. We'll never ask you to send them to us.`;
}

/**
 * The space above a block: 8 under a question (it belongs to it), 16 before text, steps or a secondary button, 24 otherwise.
 *
 * @param previous - The block above, or undefined under the heading.
 * @param next - The block being placed.
 * @returns The gap in pixels.
 */
function gapBefore(previous: EmailBlock | undefined, next: EmailBlock): number {
    if (previous?.kind === 'question')
        return 8;

    if (next.kind === 'text' || next.kind === 'steps' || (next.kind === 'button' && next.look === 'secondary'))
        return 16;

    return 24;
}

/**
 * The plain-text version: the heading, then each block, then the sign-off, separated by blank lines; links on their own line.
 *
 * @param content - What the email says.
 * @param siteUrl - The website, linked at the end.
 * @returns The text.
 */
function renderText(content: EmailContent, siteUrl: string): string {
    const blocks = content.blocks.filter((block) => block.kind !== 'backup').map((block) => {
        if (block.kind === 'code')
            return `${block.code}\n${block.caption}`;

        if (block.kind === 'button')
            return `${block.label}:\n${block.url}`;

        if (block.kind === 'steps')
            return block.items.map((item, i) => `${i + 1}. ${item}`).join('\n');

        const text = block.kind === 'note' && block.lead ? `${block.lead} ${block.text}` : block.text;

        return 'link' in block && block.link ? `${text}\n${block.link.url}` : text;
    });

    // "-- " with its space is the sign-off mark email apps fold away in replies.
    const footer = `-- \nFrontpage\n${new URL(siteUrl).origin}\n${trustLine(siteUrl)}\nSent to ${sentTo(content)}, ${content.addressNote ?? DEFAULT_ADDRESS_NOTE}.`;

    return [content.heading, ...blocks, footer].join('\n\n');
}

/**
 * Who the email went to, as the footer says it: "Ada at ada@example.com" or just the address.
 *
 * @param content - The email's recipient and name.
 * @returns The phrase, unescaped.
 */
function sentTo(content: EmailContent): string {
    return content.recipientName ? `${content.recipientName} at ${content.to}` : content.to;
}

/**
 * The HTML version: tables and inline styles, so Outlook draws it too; the <style> block only adds phone and desktop sizes.
 *
 * @param content - What the email says.
 * @param siteUrl - The website the images and the footer link come from.
 * @returns The document.
 */
function renderHtml(content: EmailContent, siteUrl: string): string {
    const image = (file: string) => escapeHtml(new URL(`/brand/email/${file}.png`, siteUrl).href);
    const site = new URL(siteUrl);
    // Long addresses may break after "@" and "." rather than mid-word.
    const addressBreaks = escapeHtml(sentTo(content)).replace(/[@.]/g, '$&<wbr>');
    const rows = content.blocks.map((block, i) => row(gapBefore(content.blocks[i - 1], block), renderBlock(block))).join('');

    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>${escapeHtml(content.subject)}</title>
<style>${STYLES}</style>
</head>
<body style="margin:0;padding:0;background:${DESK};">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">${escapeHtml(content.preheader)}${PREHEADER_PADDING}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${DESK};"><tr><td class="fp-desk" align="center" style="padding:12px;">
<!--[if mso]><table role="presentation" width="${SHEET_MAX}" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:${SHEET_MAX}px;border-collapse:separate;background:${SHEET};border:2px solid ${INK};border-right-width:5px;border-bottom-width:5px;border-radius:14px;">
<tr><td bgcolor="${LEMON}" align="center" style="background:${LEMON};border-radius:12px 12px 0 0;font-size:0;line-height:0;text-align:center;"><img src="${image(content.art)}" width="${BAND_WIDTH}" alt="Frontpage" style="display:block;width:100%;max-width:${SHEET_MAX}px;height:auto;border:0;border-radius:12px 12px 0 0;color:${INK};font-family:${FONT};font-size:24px;font-weight:800;line-height:2;"></td></tr>
<tr><td class="fp-cell" style="padding:24px;font-family:${FONT};text-align:left;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr><td><h1 style="margin:0;font-family:${FONT};font-size:28px;line-height:1.3;font-weight:800;letter-spacing:-0.02em;color:${INK};"><span style="border-bottom:5px solid ${LEMON};">${escapeHtml(content.heading)}</span></h1></td></tr>
${rows}
<tr><td height="32" style="height:32px;font-size:0;line-height:0;">&nbsp;</td></tr>
<tr><td style="border-top:1px solid ${RULE};padding-top:16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td valign="top" width="32" style="width:32px;"><table role="presentation" width="32" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;"><tr><td width="32" height="32" bgcolor="${INK}" style="width:32px;height:32px;background:${INK};border-radius:7px;font-size:0;line-height:0;"><img src="${image('mark')}" width="32" height="32" alt="" style="display:block;width:32px;height:32px;border:0;border-radius:7px;"></td></tr></table></td>
<td valign="top" style="padding-left:12px;">
<p style="margin:0;font-family:${FONT};font-size:15px;line-height:1.3;font-weight:800;color:${INK};">Frontpage</p>
<p style="margin:2px 0 0;font-family:${FONT};font-size:13px;line-height:1.4;"><a href="${escapeHtml(site.origin)}" style="color:${META};text-decoration:underline;">${escapeHtml(siteName(siteUrl))}</a></p>
<p style="margin:4px 0 0;font-family:${FONT};font-size:13px;line-height:1.5;color:${INK_2};">${escapeHtml(trustLine(siteUrl))}</p>
<p style="margin:8px 0 0;font-family:${FONT};font-size:13px;line-height:1.5;color:${META};${WRAP}">Sent to <b style="color:${INK_2};">${addressBreaks}</b>, ${tieLastWord(escapeHtml(content.addressNote ?? DEFAULT_ADDRESS_NOTE))}.</p>
</td>
</tr></table>
</td></tr>
</table>
</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body>
</html>`;
}

/**
 * One block's row in the content table; the gap is the row's top padding, which every client honours.
 *
 * @param gap - The space above, in pixels.
 * @param html - The block.
 * @returns The table row.
 */
function row(gap: number, html: string): string {
    return `<tr><td style="padding-top:${gap}px;">${html}</td></tr>\n`;
}

/**
 * A block's HTML, with its colours, sizes and (for the code) its caption.
 *
 * @param block - The block.
 * @returns Its HTML.
 */
function renderBlock(block: EmailBlock): string {
    const paragraph = (style: string, html: string) => `<p style="margin:0;font-family:${FONT};${style}">${html}</p>`;
    const caption = (html: string) => `<p style="margin:8px 0 0;font-family:${FONT};font-size:15px;line-height:1.5;color:${META};${WRAP}">${html}</p>`;

    // shortcut: a link's words must not end the text (tieLastWord rewrites that space); fine for today's copy.
    const linked = (text: string, link: EmailLink | undefined) => {
        const html = tieLastWord(escapeHtml(text));

        return link ? html.replace(escapeHtml(link.words), `<a href="${escapeHtml(link.url)}" style="color:${INK};text-decoration:underline;">${escapeHtml(link.words)}</a>`) : html;
    };

    if (block.kind === 'text')
        return paragraph(`font-size:17px;line-height:1.55;color:${INK_2};${WRAP}`, linked(block.text, block.link));

    // A heading, so screen reader users can jump to the email's one decision.
    if (block.kind === 'question')
        return `<h2 style="margin:0;font-family:${FONT};font-size:17px;line-height:1.3;font-weight:800;color:${INK};">${escapeHtml(block.text)}</h2>`;

    if (block.kind === 'steps') {
        // The li's weight and ink reach only the number; the span puts the words back to body text.
        const items = block.items.map((item, i) => `<li style="margin-top:${i ? 10 : 0}px;font-weight:800;color:${INK};"><span style="font-weight:400;color:${INK_2};">${tieLastWord(escapeHtml(item))}</span></li>`);

        // Indented by margin: Outlook on Windows ignores a list's padding.
        return `<ol style="margin:0 0 0 28px;padding:0;font-family:${FONT};font-size:17px;line-height:1.55;${WRAP}">${items.join('')}</ol>`;
    }

    if (block.kind === 'note') {
        const lead = block.lead ? `<b style="color:${INK};">${escapeHtml(block.lead)}</b> ` : '';

        return paragraph(`font-size:15px;line-height:1.5;color:${META};`, lead + linked(block.text, block.link));
    }

    if (block.kind === 'backup') {
        const url = escapeHtml(block.url);

        return paragraph(`font-size:13px;line-height:1.45;color:${META};${WRAP}`, `Button not working? Paste this link into your browser.<br><a href="${url}" style="color:${INK_2};text-decoration:underline;">${url}</a>`);
    }

    if (block.kind === 'code') {
        const disc = `<td width="36" height="36" align="center" valign="middle" aria-hidden="true" style="width:36px;height:36px;background:${LILAC};border:2.5px solid ${INK};border-radius:50%;font-family:${FONT};font-size:18px;font-weight:800;line-height:1;color:${INK};">#</td>`;
        // Shown as two halves for the eye, but with no space between them, so copying and iPhone/Mac autofill get
        // "482913" whole.
        const half = Math.ceil(block.code.length / 2);
        const halves = `${escapeHtml(block.code.slice(0, half))}<span style="padding-left:0.3em;">${escapeHtml(block.code.slice(half))}</span>`;
        const digits = `<td style="padding-left:10px;font-family:${FONT};font-size:32px;font-weight:800;letter-spacing:0.1em;line-height:1;color:${INK};font-variant-numeric:tabular-nums;white-space:nowrap;">${halves}</td>`;

        return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;"><tr><td style="background:${PAPER};border:3px solid ${INK};border-radius:999px;padding:6px 18px 6px 6px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>${disc}${digits}</tr></table></td></tr></table>${caption(tieLastWord(escapeHtml(block.caption)))}`;
    }

    const url = escapeHtml(block.url);
    const label = escapeHtml(block.label);
    // Outlook on Windows ignores a link's padding: there the cell has it (mso-padding-alt), which every other app ignores.
    const link = (color: string, padding: string) =>
        `<a href="${url}" style="display:block;padding:${padding};mso-padding-alt:0;font-family:${FONT};font-size:17px;line-height:1.3;font-weight:700;color:${color};text-decoration:none;">${label}</a>`;

    if (block.look === 'secondary') {
        return `<table role="presentation" class="fp-btn" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;"><tr><td align="center" style="mso-padding-alt:14px 24px;border:2px solid ${INK};border-radius:10px;">${link(INK, '14px 24px')}</td></tr></table>`;
    }

    return `<table role="presentation" class="fp-btn" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:separate;"><tr><td align="center" bgcolor="${LEMON}" style="mso-padding-alt:16px 24px;background:${LEMON};border:2px solid ${INK};border-right-width:4px;border-bottom-width:4px;border-radius:10px;">${link(INK, '16px 24px')}</td></tr></table>`;
}
