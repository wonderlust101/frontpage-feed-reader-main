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
                { kind: 'text', text: `${name ? `Hi ${name}!` : 'Hi!'} No problem: choose a new password with the button below. The link works once and expires in ${RESET_TOKEN_MINUTES} minutes; after that, grab a fresh one on Frontpage.` },
                { kind: 'button', label: 'Choose a new password', url, look: 'primary', backupLink: true },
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
                { kind: 'text', text: `Hi! Pop these ${CODE_LENGTH} digits into Frontpage to confirm your email address.` },
                { kind: 'code', code, caption: `Expires in ${CODE_LIFETIME_MINUTES} minutes. Too late? Choose Send a new code on Frontpage.` },
                { kind: 'note', text: "Didn't create an account? Ignore this email." },
            ],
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
 * @param changedAt - When it changed; shown in UTC so the reader can match it to what they did.
 * @returns The email to send.
 */
export function passwordChangedEmail(user: EmailUser, siteUrl: string, changedAt: Date): Email {
    const name = displayName(user);
    const date = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' }).format(changedAt);
    const time = new Intl.DateTimeFormat('en-GB', { timeStyle: 'short', timeZone: 'UTC' }).format(changedAt);

    return renderEmail(
        {
            to: user.email,
            recipientName: name,
            subject: 'Your Frontpage password was changed',
            preheader: "If this wasn't you, reset your password now.",
            heading: 'Your password was changed',
            art: 'band-changed',
            blocks: [
                { kind: 'text', text: `${name ? `Hi ${name}. ` : ''}The password for your Frontpage account was changed on ${date} at ${time} UTC. If that was you, you're all set.` },
                { kind: 'question', text: "Wasn't you?" },
                { kind: 'text', text: 'Reset your password now to lock anyone else out.' },
                { kind: 'button', label: 'Reset your password', url: new URL('/forgot-password', siteUrl).href, look: 'secondary', backupLink: false },
            ],
        },
        siteUrl,
    );
}
