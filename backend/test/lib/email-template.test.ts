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
        { kind: 'button', label: 'Choose a new password', url: 'https://api.example.com/reset/abc', look: 'primary', backupLink: true },
        { kind: 'button', label: 'Reset your password', url: 'https://www.example.com/forgot-password', look: 'secondary', backupLink: false },
        { kind: 'note', text: "Didn't ask for this? Ignore this email." },
    ],
};

describe('renderEmail', () => {
    test('html and text carry every block', () => {
        const email = renderEmail(CONTENT, SITE);

        for (const part of [
            'Reset your password',
            'Hi Ada! Choose a new password.',
            '482913',
            'Expires in 5 minutes',
            'Choose a new password',
            'https://api.example.com/reset/abc',
            'https://www.example.com/forgot-password',
        ]) {
            expect(email.html).toContain(part);
            expect(email.text).toContain(part);
        }

        expect(email.html).toContain('Didn&#39;t ask for this? Ignore this email.');
        expect(email.text).toContain("Didn't ask for this? Ignore this email.");
        expect(email.to).toBe('ada@example.com');
        expect(email.subject).toBe('Reset your Frontpage password');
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
                    { kind: 'note', text: '<b>x</b>' },
                    { kind: 'button', label: 'Go', url: 'https://example.com/?a=1&b=2', look: 'primary', backupLink: true },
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
        expect(html).toContain(`src="${SITE}/brand/email/footer.png"`);
    });

    test('images have the agreed alt text: the band names the brand, the footer art is decoration', () => {
        const html = renderEmail(CONTENT, SITE).html;

        expect(html).toMatch(/<img[^>]*band-reset\.png[^>]*alt="Frontpage"/);
        expect(html).toMatch(/<img[^>]*footer\.png[^>]*alt=""/);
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
        const footer = renderEmail(CONTENT, SITE).html.split('footer.png')[1];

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
        expect(renderEmail(CONTENT, SITE).text).toContain('Sent to Ada (ada@example.com), the email on your Frontpage account.');
        expect(renderEmail({ ...CONTENT, recipientName: '' }, SITE).text).toContain('Sent to ada@example.com, the email on your Frontpage account.');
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
