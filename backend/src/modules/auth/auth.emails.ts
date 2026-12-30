import { CODE_LENGTH, CODE_LIFETIME_MINUTES, EMAIL_UNDO_DAYS, RESET_TOKEN_MINUTES } from '@frontpage/shared';
import type { Email } from '../../lib/email';
import { displayName, renderEmail, type EmailBlock } from '../../lib/email-template';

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
                { kind: 'text', text: `${name ? `Hi ${name}!` : 'Hi!'} Let's get you back in. Choose a new password with the link below. It works once, and expires ${RESET_TOKEN_MINUTES} minutes after we sent it.` },
                { kind: 'button', label: 'Choose a new password', url, look: 'primary' },
                { kind: 'note', lead: "Didn't ask for this?", text: 'Ignore this email and your password stays the same.' },
                // Last: few readers need it, so it doesn't sit between the button and the reassurance.
                { kind: 'backup', url },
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
                // Counted from sending, which every inbox shows.
                { kind: 'code', code, caption: `This code works for ${CODE_LIFETIME_MINUTES} minutes from when we sent it.` },
                { kind: 'note', lead: "Didn't create an account?", text: 'You can ignore this email.' },
            ],
            // Not "your account": the reader may not have made one.
            addressNote: 'the address entered on Frontpage',
        },
        siteUrl,
    );
}

/**
 * The email with the code for a new address. No name and no link: whoever gets it may be a stranger, and the sign-up
 * code page would have no account for them.
 *
 * @param to - The new address.
 * @param code - The code.
 * @param siteUrl - The website the email's images and footer link come from.
 * @returns The email to send.
 */
export function emailChangeCodeEmail(to: string, code: string, siteUrl: string): Email {
    return renderEmail(
        {
            to,
            recipientName: '',
            // No code here either, as in verificationCodeEmail.
            subject: 'Your Frontpage confirmation code',
            preheader: `Enter this code to confirm your new email. It expires in ${CODE_LIFETIME_MINUTES} minutes.`,
            heading: 'Confirm your new email',
            art: 'band-code',
            blocks: [
                { kind: 'text', text: `Hi! Pop these ${CODE_LENGTH} digits into Frontpage to confirm your new email address.` },
                { kind: 'code', code, caption: `This code works for ${CODE_LIFETIME_MINUTES} minutes from when we sent it.` },
                { kind: 'note', lead: "Didn't ask for this?", text: 'Ignore this email and nothing changes.' },
            ],
            addressNote: 'the address entered on Frontpage',
        },
        siteUrl,
    );
}

/**
 * The heads-up to the old address once the email is changed. It never names the new address. The reader it wasn't gets the
 * link that takes the account back, or, without one, the steps for a device that is still signed in.
 *
 * @param user - The reader as they were before the change: the email goes to the old address.
 * @param siteUrl - The website the email's images and footer link come from.
 * @param changedAt - When it changed, shown in UTC.
 * @param undoUrl - The link; null when this address may not take the account back (auth.email-undo.ts).
 * @returns The email to send.
 */
export function emailChangedEmail(user: EmailUser, siteUrl: string, changedAt: Date, undoUrl: string | null): Email {
    const name = displayName(user);
    const wayBack: EmailBlock[] = undoUrl
        ? [
                { kind: 'text', text: 'Then someone else has your password. Take your account back: this email address returns, everyone is signed out, and you choose a new password.' },
                { kind: 'button', label: 'Take your account back', url: undoUrl, look: 'secondary' },
                { kind: 'text', text: `The link works once, for ${EMAIL_UNDO_DAYS} days after we sent it.` },
                { kind: 'backup', url: undoUrl },
            ]
        : [
                { kind: 'text', text: "Then someone else has your password. On a device where you're still signed in, do this right away:" },
                {
                    kind: 'steps',
                    // The email before the password: until it is back, the account's codes and reset links go to the thief's inbox.
                    items: [
                        'Open Settings, then Account.',
                        'Change your email back to this one.',
                        'Change your password, and leave "Sign out other devices" ticked to lock them out.',
                    ],
                },
            ];

    return renderEmail(
        {
            to: user.email,
            recipientName: name,
            subject: 'Your Frontpage email was changed',
            preheader: "Changed just now. Wasn't you? Here's what to do.",
            heading: 'Your email was changed',
            art: 'band-changed',
            blocks: [
                {
                    kind: 'text',
                    text: `${name ? `Hi ${name}. ` : ''}Your Frontpage account got a new email address just before we sent this, at ${utcStamp(changedAt)}. If that was you, you're all set. Use the new address next time you sign in.`,
                },
                { kind: 'question', text: "Wasn't you?" },
                ...wayBack,
            ],
            addressNote: 'the old address on your Frontpage account',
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
 * @param changedAt - When it changed. The email says "just before we sent this email", which inboxes show in local
 * time, with the UTC time beside it.
 * @param method - How it changed: by a reset link, or on the account page; so the reader can tell whether it was them.
 * @returns The email to send.
 */
export function passwordChangedEmail(user: EmailUser, siteUrl: string, changedAt: Date, method: 'reset' | 'account'): Email {
    const name = displayName(user);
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
                    text: `${name ? `Hi ${name}. ` : ''}Your Frontpage password was changed ${how} just before we sent this email, at ${utcStamp(changedAt)}. If that was you, you're all set.`,
                },
                { kind: 'question', text: "Wasn't you?" },
                { kind: 'text', text: "Reset it right away. Confirm your email on the next page and we'll send you a link. Once you choose a new password, everyone else is signed out." },
                { kind: 'button', label: 'Reset your password', url: linkWithEmail('/forgot-password?from=changed', user.email, siteUrl), look: 'secondary' },
            ],
        },
        siteUrl,
    );
}

/**
 * The goodbye email for a deleted account: what is gone, thanks, and what to do if it wasn't the reader. No button or
 * address: there is no account to open and nobody to write to.
 *
 * @param user - The deleted reader's email, name and whether the email was verified (callers only send to verified readers).
 * @param siteUrl - The website the email's images and footer link come from.
 * @param deletedAt - When it was deleted, shown in UTC.
 * @returns The email to send.
 */
export function accountDeletedEmail(user: EmailUser, siteUrl: string, deletedAt: Date): Email {
    const name = displayName(user);

    return renderEmail(
        {
            to: user.email,
            recipientName: name,
            subject: 'Your Frontpage account was deleted',
            preheader: 'Your feeds and categories are gone too. Thanks for reading with us.',
            heading: 'Your account was deleted',
            art: 'band-deleted',
            blocks: [
                {
                    kind: 'text',
                    text: `${name ? `Hi ${name}. ` : ''}Your Frontpage account was deleted just before we sent this email, at ${utcStamp(deletedAt)}. Your name, email, feeds and categories are gone, and we've forgotten what you read. We can't bring any of it back.`,
                },
                { kind: 'text', text: 'Thanks for reading with us. If you ever want to come back, you can sign up with the same email address and start a fresh front page.' },
                { kind: 'question', text: "Wasn't you?" },
                { kind: 'text', text: 'Then someone else has your password. If you use it anywhere else, change it there now.' },
            ],
            addressNote: 'the address on the account that was deleted',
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

/**
 * A notice's time, in UTC so it reads the same whatever zone the server is in.
 *
 * @param at - The moment.
 * @returns For example "17:32 UTC on 27 Dec 2026".
 */
function utcStamp(at: Date): string {
    const date = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' }).format(at);
    const time = new Intl.DateTimeFormat('en-GB', { timeStyle: 'short', timeZone: 'UTC' }).format(at);

    return `${time} UTC on ${date}`;
}
