import { describe, expect, test } from 'bun:test';
import { passwordChangedEmail, passwordResetEmail, verificationCodeEmail } from '../../../src/modules/auth/auth.emails';

const SITE = 'http://localhost:3000';

describe('verificationCodeEmail', () => {
    test('puts the code in the text and HTML but not in the subject or the inbox preview', () => {
        const email = verificationCodeEmail('ada@example.com', '123456', SITE);
        const preview = email.html.match(/<div[^>]*display:none[^>]*>([^&]*)/)?.[1];

        expect(email.to).toBe('ada@example.com');
        expect(email.text).toContain('123456');
        expect(email.html).toContain('123456');
        expect(email.subject).not.toContain('123456');
        expect(preview).toBe('Enter this code to confirm your email. It expires in 5 minutes.');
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

    test('greets a verified reader by name', () => {
        const email = passwordResetEmail({ email: 'ada@example.com', name: 'Ada', emailVerified: true }, URL_WITH_QUERY, SITE);

        expect(email.text).toContain('Hi Ada! Choose a new password');
        expect(email.html).toContain('Hi Ada! Choose a new password');
    });

    test('never shows the name of an unverified account, which anyone could have chosen', () => {
        const email = passwordResetEmail({ email: 'ada@example.com', name: 'Call 555-0100 to unlock', emailVerified: false }, URL_WITH_QUERY, SITE);

        expect(email.text).not.toContain('555-0100');
        expect(email.html).not.toContain('555-0100');
        expect(email.text).toContain('Hi! Choose a new password');
    });
});

describe('passwordChangedEmail', () => {
    test('says what happened calmly and links to forgot-password for the reader it wasn\'t', () => {
        const email = passwordChangedEmail({ email: 'ada@example.com', name: 'Ada', emailVerified: true }, SITE);

        expect(email.subject).toBe('Your Frontpage password was changed');
        expect(email.text).toContain('Hi Ada. The password for your Frontpage account was just changed.');
        expect(email.text).not.toContain('Hi Ada!');
        expect(email.text).toContain("Wasn't you?");
        expect(email.html).toContain(`href="${SITE}/forgot-password"`);
        expect(email.html).toContain(`${SITE}/brand/email/band-changed.png`);
    });
});
