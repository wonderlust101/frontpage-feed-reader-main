import type { Logger } from './logger';

export interface Email {
    to: string;
    subject: string;
    text: string;
    html: string;
}

export interface EmailConfig {
    apiKey: string | undefined;
    from: string | undefined;
    production: boolean;
    mailpitUrl?: string | undefined;
    /** Where a skipped or printed email is logged; lib/ can't import the server's logger, so it's passed in. */
    logger: Pick<Logger, 'info' | 'warn'>;
}

const RESEND_URL = 'https://api.resend.com/emails';
const SEND_TIMEOUT_MS = 10_000;
// Resend limits how many requests a team sends in a second.
const RETRY_PAUSE_MS = 2_000;
const MAILPIT_FALLBACK_FROM = 'frontpage@localhost';

/**
 * Sends a transactional email through Resend's REST API. Without an API key, a local run sends it to Mailpit (the
 * local test inbox) when MAILPIT_URL is set, and otherwise logs it whole; production never uses Mailpit.
 *
 * @param email - Who it's to, and its subject, text and HTML.
 * @param config - Resend's key and sender, whether this is production, Mailpit's address, and the logger.
 * @returns How it went: 'sent' (Resend), 'captured' (Mailpit), 'logged' (written to the log) or 'skipped' (production without a
 * key or sender, which also logs a warning).
 * @throws {Error} When Resend or Mailpit refuses the message or can't be reached.
 */
export async function sendEmail(email: Email, config: EmailConfig): Promise<'sent' | 'captured' | 'logged' | 'skipped'> {
    if (config.apiKey && config.from) {
        await sendThroughResend(email, config.apiKey, config.from);

        return 'sent';
    }

    if (config.production) {
        config.logger.warn({ subject: email.subject }, 'Email not sent: RESEND_API_KEY or EMAIL_FROM missing');

        return 'skipped';
    }

    if (config.mailpitUrl) {
        await sendToMailpit(email, config.mailpitUrl, config.from);

        return 'captured';
    }

    config.logger.info({ to: email.to, subject: email.subject }, `Email printed\n${email.text}`);

    return 'logged';
}

/**
 * Escapes text for use in HTML, so anything a reader typed (their name) shows as text in an email.
 *
 * @param text - The text.
 * @returns It with `& < > " '` replaced by their entities.
 */
export function escapeHtml(text: string): string {
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/**
 * Sends the message through Resend, giving up after 10 seconds. Too busy, broken or silent, it is asked once more.
 *
 * @param email - The message.
 * @param apiKey - Resend's API key.
 * @param from - The sender, e.g. "Frontpage <hi@example.com>".
 * @throws {Error} "Resend answered <status>: <body>" when it refuses the message, or when it can't be reached.
 */
async function sendThroughResend(email: Email, apiKey: string, from: string) {
    // The same for both tries, so a message that went out without its answer reaching us isn't sent twice.
    const idempotencyKey = crypto.randomUUID();
    const post = () => fetch(RESEND_URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify({ from, to: email.to, subject: email.subject, text: email.text, html: email.html }),
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    let res = await post().catch(() => null);

    if (!res || res.status === 429 || res.status >= 500) {
        await Bun.sleep(RETRY_PAUSE_MS);
        res = await post();
    }

    if (!res.ok)
        throw new Error(`Resend answered ${res.status}: ${await res.text()}`);
}

/**
 * Sends the message to Mailpit, which shows it in the local inbox (http://localhost:8025).
 *
 * @param email - The message.
 * @param mailpitUrl - Mailpit's address.
 * @param from - The sender, if set; a local address otherwise.
 * @throws {Error} When Mailpit refuses it or can't be reached.
 */
async function sendToMailpit(email: Email, mailpitUrl: string, from: string | undefined) {
    const res = await fetch(new URL('/api/v1/send', mailpitUrl), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            From: { Email: senderAddress(from) },
            To: [{ Email: email.to }],
            Subject: email.subject,
            Text: email.text,
            HTML: email.html,
        }),
        signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });

    if (!res.ok)
        throw new Error(`Mailpit answered ${res.status}: ${await res.text()}`);
}

/**
 * The bare address Mailpit's API wants as the sender.
 *
 * @param from - The sender as configured, e.g. "Frontpage <hi@example.com>".
 * @returns "hi@example.com", or a local address when no sender is set.
 */
function senderAddress(from: string | undefined) {
    if (!from)
        return MAILPIT_FALLBACK_FROM;

    return from.match(/<([^>]+)>/)?.[1] ?? from;
}
