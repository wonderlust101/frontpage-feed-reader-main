import { CODE_LIFETIME_MINUTES, RESET_TOKEN_MINUTES } from '@frontpage/shared';
import { escapeHtml, type Email } from '../../lib/email';

interface ResetEmailUser { email: string; name: string }

/**
 * The password-reset email, as plain text and HTML. The reader's name is escaped in the HTML.
 *
 * @param user - The reader's email and name.
 * @param url - The reset link Better Auth built (from AUTH_URL).
 * @returns The email to send.
 */
export function passwordResetEmail(user: ResetEmailUser, url: string): Email {
    const greeting = user.name ? `Hi ${user.name},` : 'Hi,';

    return {
        to: user.email,
        subject: 'Reset your Frontpage password',
        text: `${greeting}\n\nOpen this link to choose a new password (it expires in ${RESET_TOKEN_MINUTES} minutes):\n${url}\n\nIf you didn't ask for this, you can ignore this email.`,
        html: `<p>${escapeHtml(greeting)}</p><p><a href="${escapeHtml(url)}">Choose a new password</a> (the link expires in ${RESET_TOKEN_MINUTES} minutes).</p><p>If you didn't ask for this, you can ignore this email.</p>`,
    };
}

/**
 * The email with a new reader's confirmation code, as plain text and HTML.
 *
 * @param to - The reader's email address.
 * @param code - The code; escaped in the HTML too, though Better Auth only makes digits.
 * @returns The email to send.
 */
export function verificationCodeEmail(to: string, code: string): Email {
    return {
        to,
        // No code in the subject: subjects are written to the server log when sending fails or is skipped.
        subject: 'Your Frontpage confirmation code',
        text: `Your Frontpage code is ${code}\n\nEnter it to confirm your email address. It expires in ${CODE_LIFETIME_MINUTES} minutes.\n\nIf you didn't create an account, you can ignore this email.`,
        html: `<p>Your Frontpage code is</p><p style="font-size:24px;font-weight:bold;letter-spacing:4px">${escapeHtml(code)}</p><p>Enter it to confirm your email address. It expires in ${CODE_LIFETIME_MINUTES} minutes.</p><p>If you didn't create an account, you can ignore this email.</p>`,
    };
}
