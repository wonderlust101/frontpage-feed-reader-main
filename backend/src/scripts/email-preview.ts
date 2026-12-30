// Sends every email Frontpage sends, with sample data, so they can be checked by eye. Local use only.
// Usage: bun run email:preview                                  → Mailpit (http://localhost:8025)
//        bun run email:preview --to <inbox> [--site <public url>] → a real inbox through Resend (RESEND_API_KEY, EMAIL_FROM)
// Real inboxes load the images from --site, so it must be a public deployment that has frontend/public/brand/email/.

import { parseArgs } from 'node:util';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { sendEmail, type Email } from '../lib/email';
import { accountDeletedEmail, emailChangeCodeEmail, emailChangedEmail, passwordChangedEmail, passwordResetEmail, verificationCodeEmail } from '../modules/auth/auth.emails';

if (env.NODE_ENV === 'production') {
    console.error('email:preview is for local use.');
    process.exit(1);
}

const { values } = parseArgs({ options: { to: { type: 'string' }, site: { type: 'string' } } });

if (values.to && !(env.RESEND_API_KEY && env.EMAIL_FROM)) {
    console.error('--to needs RESEND_API_KEY and EMAIL_FROM.');
    process.exit(1);
}

const to = values.to ?? 'preview@example.com';
const site = values.site ?? env.WEB_ORIGINS[0] ?? 'http://localhost:3000';
const resetUrl = new URL('/reset-password?token=sample-token', site).href;
const samples: Email[] = [
    verificationCodeEmail(to, '482913', site),
    passwordResetEmail({ email: to, name: 'Ada', emailVerified: true }, resetUrl, site),
    passwordResetEmail({ email: to, name: 'Not shown: unverified', emailVerified: false }, resetUrl, site),
    passwordChangedEmail({ email: to, name: 'Maximiliana Featherstonehaugh', emailVerified: true }, site, new Date(), 'account'),
    accountDeletedEmail({ email: to, name: 'Ada', emailVerified: true }, site, new Date()),
    emailChangeCodeEmail(to, '402917', site),
    emailChangedEmail({ email: to, name: 'Ada', emailVerified: true }, site, new Date(), new URL('/undo-email-change#token=sample-token', site).href),
    emailChangedEmail({ email: to, name: 'Ada', emailVerified: true }, site, new Date(), null),
];

for (const email of samples) {
    // Without --to the API key is left out, so a preview can only reach Mailpit (or the console), never a real inbox.
    const result = await sendEmail(email, {
        apiKey: values.to ? env.RESEND_API_KEY : undefined,
        from: env.EMAIL_FROM,
        production: false,
        mailpitUrl: env.MAILPIT_URL ?? 'http://localhost:8025',
        logger,
    });

    console.log(`${result}: ${email.subject}`);
}
