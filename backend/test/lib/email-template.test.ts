// renderEmail: one branded layout that every email goes through, as HTML and plain text from the same content.

import { describe, expect, test } from 'bun:test';
import { displayName, renderEmail, type EmailContent } from '../../src/lib/email-template';

const SITE = 'https://www.readfrontpage.com';

const CONTENT: EmailContent = {
    to: 'ada@example.com',
    recipientName: 'Ada',
    subject: 'Reset your Frontpage password',
    preheader: 'Choose a new password.',
    heading: 'Reset your password',
    art: 'band-reset',
    blocks: [
        { kind: 'text', text: 'Hi Ada! Choose a new password.' },
        { kind: 'code', code: '482913', caption: 'Expires in 5 minutes' },
        { kind: 'question', text: "Wasn't you?" },
        { kind: 'button', label: 'Choose a new password', url: 'https://api.example.com/reset/abc', look: 'primary' },
        { kind: 'button', label: 'Reset your password', url: 'https://www.example.com/forgot-password', look: 'secondary' },
        { kind: 'note', lead: "Didn't ask for this?", text: 'Ignore this email.' },
        { kind: 'backup', url: 'https://api.example.com/reset/abc' },
    ],
};

describe('renderEmail', () => {
    test('html and text carry every block', () => {
        const email = renderEmail(CONTENT, SITE);
        // The HTML joins each paragraph's last two words with a no-break space.
        const html = email.html.replaceAll('&nbsp;', ' ');

        for (const part of [
            'Reset your password',
            'Hi Ada! Choose a new password.',
            'Expires in 5 minutes',
            'Choose a new password',
            'https://api.example.com/reset/abc',
            'https://www.example.com/forgot-password',
        ]) {
            expect(html).toContain(part);
            expect(email.text).toContain(part);
        }

        expect(email.text).toContain('482913');
        expect(html).toContain('<b style="color:#0a0a0a;">Didn&#39;t ask for this?</b> Ignore this email.');
        expect(email.text).toContain("Didn't ask for this? Ignore this email.");
        expect(email.to).toBe('ada@example.com');
        expect(email.subject).toBe('Reset your Frontpage password');
    });

    test('the backup link is fine print in the HTML only, since the text already has the button\'s URL', () => {
        const email = renderEmail(CONTENT, SITE);

        expect(email.html).toContain('Button not working? Paste this link into your browser.<br><a href="https://api.example.com/reset/abc"');
        expect(email.text).not.toContain('Button not working');
    });

    test('text has no HTML', () => {
        expect(renderEmail(CONTENT, SITE).text).not.toMatch(/<[a-z]/i);
    });

    test('the text puts each link on its own line, after its label', () => {
        expect(renderEmail(CONTENT, SITE).text).toContain('Choose a new password:\nhttps://api.example.com/reset/abc');
    });

    test('escapes every inserted value', () => {
        const email = renderEmail(
            {
                ...CONTENT,
                recipientName: '<b>x</b>',
                heading: '<b>x</b>',
                blocks: [
                    { kind: 'text', text: '<b>x</b>' },
                    { kind: 'note', lead: '<b>x</b>', text: '<b>x</b>' },
                    { kind: 'button', label: 'Go', url: 'https://example.com/?a=1&b=2', look: 'primary' },
                    { kind: 'backup', url: 'https://example.com/?a=1&b=2' },
                ],
            },
            SITE,
        );

        expect(email.html).not.toContain('<b>x');
        expect(email.html).toContain('&lt;b&gt;x&lt;/b&gt;');
        expect(email.html).toContain('href="https://example.com/?a=1&amp;b=2"');
    });

    test('images come from the site, whatever its trailing slash', () => {
        const html = renderEmail(CONTENT, `${SITE}/`).html;

        expect(html).toContain(`src="${SITE}/brand/email/band-reset.png"`);
        expect(html).toContain(`src="${SITE}/brand/email/mark.png"`);
    });

    test('images have the agreed alt text: the band names the brand, the footer mark is decoration beside the name', () => {
        const html = renderEmail(CONTENT, SITE).html;

        expect(html).toMatch(/<img[^>]*band-reset\.png[^>]*alt="Frontpage"/);
        expect(html).toMatch(/<img[^>]*mark\.png[^>]*alt=""/);
    });

    test('the preheader is hidden and padded, so inboxes do not pull body text into the preview', () => {
        const html = renderEmail(CONTENT, SITE).html;
        const preheader = html.match(/<div[^>]*display:none[^>]*>Choose a new password\.((?:&#8204;&nbsp;)+)/);

        expect(preheader).not.toBeNull();
        expect((preheader?.[1] ?? '').split('&#8204;&nbsp;').length - 1).toBeGreaterThanOrEqual(80);
    });

    test('is an accessible document: language, title and layout tables marked as presentation', () => {
        const html = renderEmail(CONTENT, SITE).html;
        const tables = html.match(/<table[^>]*>/g) ?? [];

        expect(html).toContain('<html lang="en"');
        expect(html).toContain('<title>Reset your Frontpage password</title>');
        expect(tables.length).toBeGreaterThan(0);
        expect(tables.every((table) => table.includes('role="presentation"'))).toBe(true);
    });

    test('stays light in every mode and carries the phone and desktop sizes', () => {
        const html = renderEmail(CONTENT, SITE).html;

        expect(html).toContain('<meta name="color-scheme" content="light only">');
        expect(html).toContain('color-scheme: light only');
        expect(html).not.toContain('prefers-color-scheme');
        expect(html).toContain('max-width: 359px');
        expect(html).toContain('min-width: 640px');
    });

    test('text wraps a long unbroken name instead of widening the email', () => {
        const greeting = renderEmail(CONTENT, SITE).html.split('Hi Ada!')[0]?.split('<p').at(-1);

        expect(greeting).toContain('overflow-wrap:anywhere');
    });

    test('the footer wraps long addresses instead of widening the email', () => {
        const footer = renderEmail(CONTENT, SITE).html.split('mark.png')[1];

        expect(footer).toContain('overflow-wrap:anywhere');
    });

    test("stays under Gmail's clipping size", () => {
        const long = { ...CONTENT, blocks: Array.from({ length: 10 }, () => ({ kind: 'text' as const, text: 'x'.repeat(200) })) };

        expect(new TextEncoder().encode(renderEmail(long, SITE).html).length).toBeLessThan(102_400);
    });

    test('never uses pure white', () => {
        expect(renderEmail(CONTENT, SITE).html.toLowerCase()).not.toContain('#ffffff');
    });

    test('the footer names a verified reader, and only the address otherwise', () => {
        expect(renderEmail(CONTENT, SITE).text).toContain('Sent to Ada at ada@example.com, the address on your Frontpage account.');
        expect(renderEmail({ ...CONTENT, recipientName: '' }, SITE).text).toContain('Sent to ada@example.com, the address on your Frontpage account.');
    });

    test('the footer signs off as Frontpage, with the site and how to spot a fake, in html and text', () => {
        const { html, text } = renderEmail(CONTENT, SITE);
        const trust = 'Only enter your password or a code on readfrontpage.com. We&#39;ll never ask you to send them to us.';

        expect(html).toContain(trust);
        expect(html).toContain(`href="${SITE}"`);
        expect(html).toContain('>readfrontpage.com</a>');
        expect(text).toContain(`-- \nFrontpage\n${SITE}\nOnly enter your password or a code on readfrontpage.com. We'll never ask you to send them to us.\nSent to Ada at ada@example.com, the address on your Frontpage account.`);
    });

    test('the sent-to line breaks a long address after "@" and "." and never leaves its last word alone', () => {
        const html = renderEmail(CONTENT, SITE).html;

        expect(html).toContain('ada@<wbr>example.<wbr>com');
        expect(html).toContain('the address on your Frontpage&nbsp;account.');
    });

    test('the code shows as two halves but copies as one run of digits', () => {
        expect(renderEmail(CONTENT, SITE).html).toContain('482<span style="padding-left:0.3em;">913</span>');
    });

    test('a question is a heading, so screen readers can jump to it', () => {
        expect(renderEmail(CONTENT, SITE).html).toMatch(/<h2[^>]*>Wasn&#39;t you\?<\/h2>/);
    });

    test('paragraphs never end on one word alone', () => {
        const html = renderEmail(CONTENT, SITE).html;

        expect(html).toContain('Choose a new&nbsp;password.');
        expect(html).toContain('Ignore this&nbsp;email.');
    });

    test('a steps block is a numbered list, one item per line in the plain text, with every item escaped and no last word alone', () => {
        const { html, text } = renderEmail({ ...CONTENT, blocks: [{ kind: 'steps', items: ['Open Settings, then Account.', 'Press <b>Save</b>.'] }] }, SITE);
        const list = html.match(/<ol [^>]*>(.*?)<\/ol>/)?.[1] ?? '';

        expect([...list.matchAll(/<li [^>]*><span [^>]*>(.*?)<\/span><\/li>/g)].map((item) => item[1])).toEqual(['Open Settings, then&nbsp;Account.', 'Press&nbsp;&lt;b&gt;Save&lt;/b&gt;.']);
        expect(html).not.toContain('<b>Save');
        expect(text).toContain('\n\n1. Open Settings, then Account.\n2. Press <b>Save</b>.\n\n');
    });

    test('a steps block sits as close to the block above as text does', () => {
        const { html } = renderEmail({ ...CONTENT, blocks: [{ kind: 'text', text: 'Do this:' }, { kind: 'steps', items: ['Open Settings.'] }] }, SITE);

        expect(html).toMatch(/<td style="padding-top:16px;"><ol /);
    });

    test('the numbers are indented by margin: Outlook on Windows ignores a list\'s padding', () => {
        const { html } = renderEmail({ ...CONTENT, blocks: [{ kind: 'steps', items: ['Open Settings.'] }] }, SITE);

        expect(html).toContain('<ol style="margin:0 0 0 28px;padding:0;');
    });

    test('a text block can link some of its words; the plain text puts the URL after them', () => {
        const linked = { ...CONTENT, blocks: [{ kind: 'text' as const, text: 'After that, grab a fresh one on Frontpage.', link: { words: 'grab a fresh one', url: 'https://www.example.com/forgot-password' } }] };
        const { html, text } = renderEmail(linked, SITE);

        expect(html).toContain('<a href="https://www.example.com/forgot-password" style="color:#0a0a0a;text-decoration:underline;">grab a fresh one</a>');
        expect(text).toContain('After that, grab a fresh one on Frontpage.\nhttps://www.example.com/forgot-password');
    });

    test('an email can say what its address is', () => {
        const { html, text } = renderEmail({ ...CONTENT, addressNote: 'the address entered on Frontpage' }, SITE);

        expect(text).toContain('Sent to Ada at ada@example.com, the address entered on Frontpage.');
        expect(html).toContain('the address entered on&nbsp;Frontpage.');
    });

    test('with images blocked, the band\'s alt text sits centred', () => {
        expect(renderEmail(CONTENT, SITE).html).toMatch(/<td bgcolor="#ffd000" align="center"[^>]*text-align:center;[^>]*><img[^>]*band-reset/);
    });

    test('the desk padding is set once, so the phone and desktop sizes are not doubled', () => {
        expect(renderEmail(CONTENT, SITE).html.match(/class="fp-desk"/g)).toHaveLength(1);
    });

    // Outlook on Windows ignores a link's padding, and reads mso-padding-alt on its cell; every other app does the reverse.
    test('buttons have their padding in Outlook on Windows too, once', () => {
        const { html } = renderEmail(CONTENT, SITE);

        expect(html).toMatch(/<td align="center" bgcolor="[^"]+" style="[^"]*mso-padding-alt:16px 24px;[^"]*"><a [^>]*style="[^"]*padding:16px 24px;mso-padding-alt:0;/);
        expect(html).toMatch(/<td align="center" style="[^"]*mso-padding-alt:14px 24px;[^"]*"><a [^>]*style="[^"]*padding:14px 24px;mso-padding-alt:0;/);
    });

    test('buttons size to their label on desktop and keep their label on one line on the smallest phones', () => {
        const html = renderEmail(CONTENT, SITE).html;

        expect(html.match(/<table role="presentation" class="fp-btn"/g)).toHaveLength(2);
        expect(html).toContain('.fp-btn { width: auto !important; }');
        expect(html).toContain('.fp-btn a { padding-left: 12px !important; padding-right: 12px !important; }');
    });

    test('a blocked footer mark leaves an ink tile, not an empty box', () => {
        expect(renderEmail(CONTENT, SITE).html).toMatch(/bgcolor="#0a0a0a"[^>]*>\s*<img[^>]*mark\.png/);
    });

    test('the sheet grows to 680 wide on large screens, Outlook included', () => {
        const html = renderEmail(CONTENT, SITE).html;

        expect(html).toContain('max-width:680px');
        expect(html).not.toContain('600');
        expect(html).toContain('<!--[if mso]><table role="presentation" width="680"');
        expect(html).toMatch(/<img[^>]*band-reset\.png[^>]*width="673"/);
    });
});

describe('displayName', () => {
    test('a verified reader is named', () => {
        expect(displayName({ name: 'Ada', emailVerified: true })).toBe('Ada');
    });

    test('an unverified reader is not named, whatever they typed', () => {
        expect(displayName({ name: 'Call 555-0100 to unlock', emailVerified: false })).toBe('');
    });

    test('a blank name is no name', () => {
        expect(displayName({ name: '   ', emailVerified: true })).toBe('');
    });
});
