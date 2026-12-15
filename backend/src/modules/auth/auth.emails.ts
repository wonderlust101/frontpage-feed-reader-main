import { CODE_LENGTH, CODE_LIFETIME_MINUTES, RESET_TOKEN_MINUTES } from '@frontpage/shared';
import type { Email } from '../../lib/email';
import { displayName, renderEmail } from '../../lib/email-template';

interface EmailUser { email: string; name: string; emailVerified: boolean }

/**
 * The password-reset email. The reader's name shows only when their email is verified.
 *
 * @param user - The reader's email, name and whether the email is verified.
 * @param url - The reset link: the site's reset page with the token.
 * @param siteUrl - The website the email's images and footer link come from.
 * @returns The email to send.
 */
export function passwordResetEmail(user: EmailUser, url: string, siteUrl: string): Email {
    const name = displayName(user);

    return renderEmail(
        {
            to: user.email,
            recipientName: name,
            subject: 'Reset your Frontpage password',
            preheader: `Choose a new password. The link expires in ${RESET_TOKEN_MINUTES} minutes.`,
            heading: 'Reset your password',
            art: 'band-reset',
            blocks: [
                { kind: 'text', text: `${name ? `Hi ${name}!` : 'Hi!'} No problem: choose a new password with the button below. The link works once and expires in ${RESET_TOKEN_MINUTES} minutes.` },
                { kind: 'button', label: 'Choose a new password', url, look: 'primary', backupLink: true },
                // Below the action, so the first link a reader meets is the button.
                { kind: 'note', text: 'Link expired? Get a fresh one on Frontpage.', link: { words: 'Get a fresh one', url: new URL('/forgot-password', siteUrl).href } },
                { kind: 'note', text: "Didn't ask for this? Ignore this email; your password stays the same." },
            ],
        },
        siteUrl,
    );
}

/**
 * The email with a new reader's confirmation code. It never names the reader: the address may not be theirs yet.
 *
 * @param to - The reader's email address.
 * @param code - The code; escaped in the HTML too, though Better Auth only makes digits.
 * @param siteUrl - The website the email's images and footer link come from.
 * @returns The email to send.
 */
export function verificationCodeEmail(to: string, code: string, siteUrl: string): Email {
    return renderEmail(
        {
            to,
            recipientName: '',
            // No code in the subject (subjects are logged when sending fails) or the preview (it shows on lock screens).
            subject: 'Your Frontpage confirmation code',
            preheader: `Enter this code to confirm your email. It expires in ${CODE_LIFETIME_MINUTES} minutes.`,
            heading: 'Confirm your email',
            art: 'band-code',
            blocks: [
                // "digits" tells a screen reader user to read it digit by digit, not as one number.
                // The link opens the code step for this address on any device; the address rides in the #fragment, which
                // browsers never send to a server.
                {
                    kind: 'text',
                    text: `Hi! Pop these ${CODE_LENGTH} digits into Frontpage to confirm your email address.`,
                    link: { words: 'Frontpage', url: linkWithEmail('/verify-email', to, siteUrl) },
                },
                // Counted from sending, which every inbox shows; the quotes mark the app's button name.
                { kind: 'code', code, caption: `Expires ${CODE_LIFETIME_MINUTES} minutes after this email was sent. Too late? Choose "Send a new code" on Frontpage.` },
                { kind: 'note', text: "Didn't create an account? Ignore this email." },
            ],
            // Not "your account": the reader may not have made one.
            addressNote: 'the address entered on Frontpage',
        },
        siteUrl,
    );
}

/**
 * The notice that a reader's password was changed. Calm on purpose: most readers changed it themselves, so it tells
 * them first that they're set, and the way out ("Reset your password") is a secondary button, not the Lemon one.
 *
 * @param user - The reader's email, name and whether the email is verified (callers only send to verified readers).
 * @param siteUrl - The website the email's images and links come from.
 * @param changedAt - When it changed. The email says "just before this email was sent", which inboxes show in local
 * time, with the UTC time beside it.
 * @param method - How it changed: by a reset link, or on the account page; so the reader can tell whether it was them.
 * @returns The email to send.
 */
export function passwordChangedEmail(user: EmailUser, siteUrl: string, changedAt: Date, method: 'reset' | 'account'): Email {
    const name = displayName(user);
    const date = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' }).format(changedAt);
    const time = new Intl.DateTimeFormat('en-GB', { timeStyle: 'short', timeZone: 'UTC' }).format(changedAt);
    const how = method === 'reset' ? 'with a reset link' : 'from your account page';

    return renderEmail(
        {
            to: user.email,
            recipientName: name,
            subject: 'Your Frontpage password was changed',
            // The facts first, so a lock-screen preview lets most readers dismiss it.
            preheader: `Changed ${how} just now. Wasn't you? Reset it from this email.`,
            heading: 'Your password was changed',
            art: 'band-changed',
            blocks: [
                {
                    kind: 'text',
                    text: `${name ? `Hi ${name}. ` : ''}The password for your Frontpage account was changed ${how} just before this email was sent (${time} UTC, ${date}). If that was you, you're all set.`,
                },
                { kind: 'question', text: "Wasn't you?" },
                { kind: 'text', text: "Reset it now: confirm your email on the next page and we'll send a link to choose a new password. That signs everyone else out." },
                { kind: 'button', label: 'Reset your password', url: linkWithEmail('/forgot-password?from=changed', user.email, siteUrl), look: 'secondary', backupLink: false },
            ],
        },
        siteUrl,
    );
}

/**
 * A link to a page of the site that fills in the reader's address. The address goes in the #fragment, which browsers
 * never send to a server or another site, so it stays out of logs (the app's rule: an email never goes in a URL the
 * server sees).
 *
 * @param path - The page, with any query, e.g. "/verify-email".
 * @param email - The reader's address.
 * @param siteUrl - The website.
 * @returns The absolute link.
 */
function linkWithEmail(path: string, email: string, siteUrl: string): string {
    const link = new URL(path, siteUrl);

    link.hash = new URLSearchParams({ email }).toString();

    return link.href;
}
