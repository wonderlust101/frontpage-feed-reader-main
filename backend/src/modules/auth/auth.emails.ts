import { CODE_LIFETIME_MINUTES, RESET_TOKEN_MINUTES } from '@frontpage/shared';
import type { Email } from '../../lib/email';
import { displayName, renderEmail } from '../../lib/email-template';

interface EmailUser { email: string; name: string; emailVerified: boolean }

/**
 * The password-reset email. The reader's name shows only when their email is verified.
 *
 * @param user - The reader's email, name and whether the email is verified.
 * @param url - The reset link Better Auth built (from AUTH_URL).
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
                { kind: 'text', text: `${name ? `Hi ${name}!` : 'Hi!'} Choose a new password with the button below. The link works once and expires in ${RESET_TOKEN_MINUTES} minutes.` },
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
                { kind: 'text', text: 'Hi! Enter this code on Frontpage to confirm your email address.' },
                { kind: 'code', code, caption: `Expires in ${CODE_LIFETIME_MINUTES} minutes` },
                { kind: 'note', text: "Didn't create an account? Ignore this email." },
            ],
        },
        siteUrl,
    );
}

/**
 * The notice that a reader's password was just changed. Calm on purpose: most readers changed it themselves, so the
 * way out ("Reset your password") is a secondary button, not the Lemon one.
 *
 * @param user - The reader's email, name and whether the email is verified (callers only send to verified readers).
 * @param siteUrl - The website the email's images and links come from.
 * @returns The email to send.
 */
export function passwordChangedEmail(user: EmailUser, siteUrl: string): Email {
    const name = displayName(user);

    return renderEmail(
        {
            to: user.email,
            recipientName: name,
            subject: 'Your Frontpage password was changed',
            preheader: "If this wasn't you, reset your password now.",
            heading: 'Your password was changed',
            art: 'band-changed',
            blocks: [
                { kind: 'text', text: `${name ? `Hi ${name}. ` : ''}The password for your Frontpage account was just changed.` },
                { kind: 'question', text: "Wasn't you?" },
                { kind: 'text', text: 'Reset your password now to lock anyone else out.' },
                { kind: 'button', label: 'Reset your password', url: new URL('/forgot-password', siteUrl).href, look: 'secondary', backupLink: false },
                { kind: 'note', text: 'If it was you, there is nothing to do.' },
            ],
        },
        siteUrl,
    );
}
