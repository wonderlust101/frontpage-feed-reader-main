import { describe, expect, test } from 'bun:test';
import { accountDeletedEmail, emailChangeCodeEmail, emailChangedEmail, passwordChangedEmail, passwordResetEmail, verificationCodeEmail } from '../../../src/modules/auth/auth.emails';

const SITE = 'http://localhost:3000';

describe('verificationCodeEmail', () => {
    test('puts the code in the text and HTML but not in the subject or the inbox preview', () => {
        const email = verificationCodeEmail('ada@example.com', '123456', SITE);
        const preview = email.html.match(/<div[^>]*display:none[^>]*>([^&]*)/)?.[1];

        expect(email.to).toBe('ada@example.com');
        expect(email.text).toContain('123456');
        // Two halves for the eye, with no space between them, so copying gets the code whole.
        expect(email.html).toContain('123<span style="padding-left:0.3em;">456</span>');
        expect(email.subject).not.toContain('123456');
        expect(preview).toBe('Enter this code to confirm your email. It expires in 10 minutes.');
    });

    test('says how to read the code, and when it expires', () => {
        const { text } = verificationCodeEmail('ada@example.com', '123456', SITE);

        expect(text).toContain('Hi! Pop these 6 digits into Frontpage to confirm your email address.');
        expect(text).toContain('This code works for 10 minutes from when we sent it.');
        expect(text).toContain("Didn't create an account? You can ignore this email.");
        // The code page already offers a new code once this one expires.
        expect(text).not.toContain('Too late?');
    });

    test('links Frontpage to the code step for this address, with the address kept out of what the server sees', () => {
        const { html } = verificationCodeEmail('ada@example.com', '123456', SITE);

        expect(html).toContain(`<a href="${SITE}/verify-email#email=ada%40example.com" style="color:#0a0a0a;text-decoration:underline;">Frontpage</a>`);
    });

    test('does not tell a reader who may have no account that they have one', () => {
        expect(verificationCodeEmail('ada@example.com', '123456', SITE).text).toContain('Sent to ada@example.com, the address entered on Frontpage.');
    });

    test('uses its own sticker band', () => {
        expect(verificationCodeEmail('ada@example.com', '123456', SITE).html).toContain(`${SITE}/brand/email/band-code.png`);
    });
});

describe('passwordResetEmail', () => {
    const URL_WITH_QUERY = 'http://localhost:4000/api/auth/reset-password/abc?callbackURL=http%3A%2F%2Fx&a=1';

    test('escapes the name and link in the HTML and keeps the raw link in the text', () => {
        const email = passwordResetEmail({ email: 'ada@example.com', name: '<b>Ada</b>', emailVerified: true }, URL_WITH_QUERY, SITE);

        expect(email.to).toBe('ada@example.com');
        expect(email.html).toContain('Hi &lt;b&gt;Ada&lt;/b&gt;!');
        expect(email.html).toContain('href="http://localhost:4000/api/auth/reset-password/abc?callbackURL=http%3A%2F%2Fx&amp;a=1"');
        expect(email.html).not.toContain('<b>Ada');
        expect(email.text).toContain(URL_WITH_QUERY);
    });

    test('reads button, then the "didn\'t ask" note, then the backup link as fine print', () => {
        const { html, text } = passwordResetEmail({ email: 'ada@example.com', name: 'Ada', emailVerified: true }, URL_WITH_QUERY, SITE);
        const button = html.indexOf('Choose a new password</a>');
        const note = html.indexOf('Didn&#39;t ask for this?</b>');

        expect(button).toBeLessThan(note);
        expect(note).toBeLessThan(html.indexOf('Button not working?'));
        expect(text).toContain("Didn't ask for this? Ignore this email and your password stays the same.");
        // An expired link opens the reset page's own "get a new link" state.
        expect(text).not.toContain('Link expired?');
    });

    test('greets a verified reader by name', () => {
        const email = passwordResetEmail({ email: 'ada@example.com', name: 'Ada', emailVerified: true }, URL_WITH_QUERY, SITE);

        expect(email.text).toContain("Hi Ada! Let's get you back in. Choose a new password with the link below.");
        expect(email.text).toContain('It works once, and expires 60 minutes after we sent it.');
        expect(email.html).toContain('Hi Ada! Let&#39;s get you back in.');
    });

    test('never shows the name of an unverified account, which anyone could have chosen', () => {
        const email = passwordResetEmail({ email: 'ada@example.com', name: 'Call 555-0100 to unlock', emailVerified: false }, URL_WITH_QUERY, SITE);

        expect(email.text).not.toContain('555-0100');
        expect(email.html).not.toContain('555-0100');
        expect(email.text).toContain("Hi! Let's get you back in.");
    });
});

describe('passwordChangedEmail', () => {
    test('says when it changed and that the reader is set, then links to forgot-password for the reader it wasn\'t', () => {
        const email = passwordChangedEmail({ email: 'ada@example.com', name: 'Ada', emailVerified: true }, SITE, new Date('2026-12-14T14:32:09Z'), 'account');

        expect(email.subject).toBe('Your Frontpage password was changed');
        expect(email.text).toContain("Hi Ada. Your Frontpage password was changed from your account page just before we sent this email, at 14:32 UTC on 14 Dec 2026. If that was you, you're all set.");
        expect(email.text).toContain("Reset it right away. Confirm your email on the next page and we'll send you a link. Once you choose a new password, everyone else is signed out.");
        expect(email.html).toContain(`href="${SITE}/forgot-password?from=changed#email=ada%40example.com"`);
        expect(email.html).toMatch(/display:none[^>]*>Changed from your account page just now\. Wasn&#39;t you\? Reset it from this email\./);
        expect(email.text).not.toContain('nothing to do');
        expect(email.text).not.toContain('Hi Ada!');
        expect(email.text).toContain("Wasn't you?");
        expect(email.html).toContain(`${SITE}/brand/email/band-changed.png`);
    });

    test('says when a reset link changed it', () => {
        const email = passwordChangedEmail({ email: 'ada@example.com', name: 'Ada', emailVerified: true }, SITE, new Date('2026-12-14T14:32:09Z'), 'reset');

        expect(email.text).toContain('was changed with a reset link just before we sent this email');
    });
});

describe('accountDeletedEmail', () => {
    const ADA = { email: 'ada@example.com', name: 'Ada', emailVerified: true };
    const DELETED_AT = new Date('2026-12-27T17:32:00Z');

    test('says when the account was deleted, what is gone, thanks the reader, then helps the one it wasn\'t', () => {
        const email = accountDeletedEmail(ADA, SITE, DELETED_AT);

        expect(email.to).toBe('ada@example.com');
        expect(email.subject).toBe('Your Frontpage account was deleted');
        expect(email.text).toStartWith([
            'Your account was deleted',
            "Hi Ada. Your Frontpage account was deleted just before we sent this email, at 17:32 UTC on 27 Dec 2026. Your name, email, feeds and categories are gone, and we've forgotten what you read. We can't bring any of it back.",
            'Thanks for reading with us. If you ever want to come back, you can sign up with the same email address and start a fresh front page.',
            "Wasn't you?",
            'Then someone else has your password. If you use it anywhere else, change it there now.',
            '-- ',
        ].join('\n\n'));
        expect(email.html).toMatch(/display:none[^>]*>Your feeds and categories are gone too\. Thanks for reading with us\./);
    });

    test('has no button, and no address to write to', () => {
        const { html, text } = accountDeletedEmail(ADA, SITE, DELETED_AT);

        expect(html).not.toContain('class="fp-btn"');
        expect(html).not.toContain('mailto:');
        expect(html.toLowerCase()).not.toContain('reply');
        expect(text.toLowerCase()).not.toContain('reply');
    });

    test('says in the footer that the account is gone, under its own band', () => {
        const { html, text } = accountDeletedEmail(ADA, SITE, DELETED_AT);

        expect(text).toContain('Sent to Ada at ada@example.com, the address on the account that was deleted.');
        expect(html).toContain(`${SITE}/brand/email/band-deleted.png`);
    });

    test('escapes the name in the HTML', () => {
        const { html } = accountDeletedEmail({ ...ADA, name: '<b>Ada</b>' }, SITE, DELETED_AT);

        expect(html).toContain('Hi &lt;b&gt;Ada&lt;/b&gt;.');
        expect(html).not.toContain('<b>Ada');
    });

    test('never shows the name of an unverified account', () => {
        const { html, text } = accountDeletedEmail({ ...ADA, name: 'Call 555-0100', emailVerified: false }, SITE, DELETED_AT);

        expect(html).not.toContain('555-0100');
        expect(text).not.toContain('555-0100');
        expect(text).toContain('Your account was deleted\n\nYour Frontpage account was deleted just before');
    });
});

describe('emailChangeCodeEmail', () => {
    const email = emailChangeCodeEmail('new@example.com', '402917', SITE);

    test('asks to confirm the new address, with the code and how long it lasts', () => {
        expect(email.to).toBe('new@example.com');
        expect(email.subject).toBe('Your Frontpage confirmation code');
        expect(email.text).toStartWith([
            'Confirm your new email',
            'Hi! Pop these 6 digits into Frontpage to confirm your new email address.',
            '402917\nThis code works for 10 minutes from when we sent it.',
            "Didn't ask for this? Ignore this email and nothing changes.",
            '-- ',
        ].join('\n\n'));
        expect(email.text).toContain('Sent to new@example.com, the address entered on Frontpage.');
        expect(email.html).toContain(`${SITE}/brand/email/band-code.png`);
    });

    test('keeps the code out of the subject and the inbox preview', () => {
        expect(email.subject).not.toContain('402917');
        expect(email.html.match(/<div[^>]*display:none[^>]*>([^&]*)/)?.[1]).toBe('Enter this code to confirm your new email. It expires in 10 minutes.');
    });

    test('has no link but the footer\'s, since whoever gets it may be a stranger with no account', () => {
        expect([...email.html.matchAll(/href="([^"]*)"/g)].map((link) => link[1])).toEqual([SITE]);
        expect(email.text.split('\n-- ')[0]).not.toContain('http');
    });
});

describe('emailChangedEmail', () => {
    const ADA = { email: 'ada@example.com', name: 'Ada', emailVerified: true };
    const CHANGED_AT = new Date('2026-12-28T17:32:00Z');

    test('tells the old address when it changed, then the three steps for a reader it wasn\'t', () => {
        const email = emailChangedEmail(ADA, SITE, CHANGED_AT, null);

        expect(email.to).toBe('ada@example.com');
        expect(email.subject).toBe('Your Frontpage email was changed');
        expect(email.text).toStartWith([
            'Your email was changed',
            "Hi Ada. Your Frontpage account got a new email address just before we sent this, at 17:32 UTC on 28 Dec 2026. If that was you, you're all set. Use the new address next time you sign in.",
            "Wasn't you?",
            "Then someone else has your password. On a device where you're still signed in, do this right away:",
            '1. Open Settings, then Account.\n2. Change your email back to this one.\n3. Change your password, and leave "Sign out other devices" ticked to lock them out.',
            '-- ',
        ].join('\n\n'));
        expect(email.text).toContain('Sent to Ada at ada@example.com, the old address on your Frontpage account.');
        expect(email.html).toMatch(/display:none[^>]*>Changed just now\. Wasn&#39;t you\? Here&#39;s what to do\./);
        expect(email.html).toContain(`${SITE}/brand/email/band-changed.png`);
    });

    test('with a link, takes the account back in one press, and says how long that works', () => {
        const url = `${SITE}/undo-email-change#token=abc`;
        const { html, text } = emailChangedEmail(ADA, SITE, CHANGED_AT, url);

        expect(text).toContain([
            "Wasn't you?",
            'Then someone else has your password. Take your account back: this email address returns, everyone is signed out, and you choose a new password.',
            `Take your account back:\n${url}`,
            'The link works once, for 7 days after we sent it.',
        ].join('\n\n'));
        expect(text).not.toContain('Open Settings');
        expect(html).toContain(`href="${url}"`);
    });

    test('without one has no button, and no address to write to', () => {
        const { html, text } = emailChangedEmail(ADA, SITE, CHANGED_AT, null);

        expect(html).not.toContain('class="fp-btn"');
        expect(html).not.toContain('mailto:');
        expect(text.toLowerCase()).not.toContain('reply');
        // The only address in it is the old one it is sent to.
        expect(new Set(text.match(/\S+@[\w.-]*\w/g))).toEqual(new Set(['ada@example.com']));
    });

    test('never shows the name of an unverified account', () => {
        const { html, text } = emailChangedEmail({ ...ADA, name: 'Call 555-0100', emailVerified: false }, SITE, CHANGED_AT, null);

        expect(html).not.toContain('555-0100');
        expect(text).toContain('Your email was changed\n\nYour Frontpage account got a new email address');
    });

    test.each(['Ada, undo it at https://evil.example/undo', 'evil://undo', 'WWW.evil', 'Ada evil.example', 'evil2.example'])('leaves out a name an inbox would turn into a link: %s', (name) => {
        const { html, text } = emailChangedEmail({ ...ADA, name }, SITE, CHANGED_AT, null);

        expect(html.toLowerCase()).not.toContain('evil');
        expect(text).toContain('Your email was changed\n\nYour Frontpage account got a new email address');
        expect(text).toContain('Sent to ada@example.com, the old address');
    });

    test.each(['J.R.R. Tolkien', 'Dr. Ada Lovelace'])('greets a name with dots in it: %s', (name) => {
        expect(emailChangedEmail({ ...ADA, name }, SITE, CHANGED_AT, null).text).toContain(`Hi ${name}. Your Frontpage account`);
    });
});
