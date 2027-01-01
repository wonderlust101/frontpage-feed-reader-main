// A step whose mood differs from its page's (a sent link, an expired one) carries its own panel text, so the Lemon
// panel never cheers beside bad news. A plain module, so server pages and client forms can both import it.

import { CODE_LENGTH, CODE_LIFETIME_MINUTES, EMAIL_UNDO_DAYS } from '@frontpage/shared';

export interface PanelText { headline: string; line: string }

export interface Heading { title: string; description: string; panel?: PanelText }

export type SignInArrival = 'reset' | 'ended' | null;

export const SIGN_IN_HEADINGS = {
    default: { title: 'Sign In', description: 'Good to see you again. Your front page is waiting.' },
    reset: { title: 'Password Changed', description: 'Your new password is set. Sign in with it and you’re back.' },
    // From a page only a reader can see, once their session has ended: signed out on another device, say.
    ended: { title: 'You Were Signed Out', description: 'Sign in again and you’ll be right back where you were.' },
} satisfies Record<string, Heading>;

export const SIGN_UP_HEADING = {
    title: 'Create Account',
    description: 'It takes a minute. Your feeds, your categories and what you’ve read will be there on every device you use.',
} satisfies Heading;

// After a break-in, when a new password is the way out.
const BACK_IN_YOUR_HANDS: PanelText = { headline: 'Back in\nYour Hands.', line: 'A new password signs everyone else out.' };

export const FORGOT_PASSWORD_HEADINGS = {
    default: { title: 'Forgot Your Password?', description: 'No problem. Tell us your email and we’ll send you a reset link.' },
    // From the "password changed" email's "Wasn't you?": the reader fears a break-in, so nothing here says "no problem".
    secure: {
        title: 'Lock Your Account Back Down',
        description: 'Confirm your email and we’ll send a link. Choosing a new password signs everyone else out.',
        panel: BACK_IN_YOUR_HANDS,
    },
    sent: {
        title: 'Check Your Inbox',
        description: 'One click on the link and you’re picking a new password.',
        panel: { headline: 'On Its\nWay.', line: 'Look for an email from Frontpage.' },
    },
} satisfies Record<string, Heading>;

export const RESET_PASSWORD_HEADINGS = {
    choose: { title: 'Choose a New Password', description: 'Make it one you’ll remember. It works on every device from now on.' },
    expired: {
        title: 'This Link No Longer Works',
        description: 'No harm done. Grab a fresh one and you’ll be back in a moment.',
        panel: { headline: 'Links Go\nStale.', line: 'Your feeds don’t. Grab a fresh link.' },
    },
    // Without a token: loaded again after the form took it out of the address. The link in the email may still work.
    reloaded: { title: 'Open Your Link Again', description: 'This page forgets the link once it’s open. Go back to our email and press it again, or get a new one.' },
} satisfies Record<string, Heading>;

// From "Wasn't you?" in the email to an account's old address.
export const UNDO_EMAIL_HEADINGS = {
    default: {
        title: 'Take Your Account Back',
        description: 'This brings your old email back and signs everyone out. Then you choose a new password.',
        panel: BACK_IN_YOUR_HANDS,
    },
    choose: {
        title: 'Choose a New Password',
        description: 'Your old email is back and everyone is signed out. Pick a password nobody else knows, and the account is yours alone.',
        panel: BACK_IN_YOUR_HANDS,
    },
    expired: {
        title: 'This Link No Longer Works',
        description: `It works once, for ${EMAIL_UNDO_DAYS} days. If you’ve used it already, your old email is back, and you can reset your password with it. Still signed in somewhere? Change your email back in Settings.`,
        panel: BACK_IN_YOUR_HANDS,
    },
    // Without a token: loaded again after the form took it out of the address. The link in the email still works.
    reloaded: {
        title: 'Open Your Link Again',
        description: 'This page forgets the link once it’s open. Go back to our email and press it again.',
        panel: BACK_IN_YOUR_HANDS,
    },
} satisfies Record<string, Heading>;

export const VERIFY_EMAIL_HEADINGS = {
    default: { title: 'Confirm Your Email', description: 'Just checking it’s really you, so you can always get back in.' },
    emailStep: { title: 'Where Should the Code Go?', description: `Pop in your email and we’ll send ${CODE_LENGTH} digits over.` },
} satisfies Record<string, Heading>;

export const CHOOSE_PASSWORD_HEADING = {
    title: 'Choose Your Password',
    description: 'Your email’s confirmed. The account was started in another browser, so we signed that one out. Pick a new password and you’re set.',
    panel: { headline: 'One Key,\nAll Yours.', line: 'Pick a password and your feeds are next.' },
} satisfies Heading;

// Before the code is sent, to a signed-in reader's own address.
export function sendCodeHeading(email: string): Heading {
    return { title: VERIFY_EMAIL_HEADINGS.default.title, description: `We’ll send a ${CODE_LENGTH}-digit code to ${email}.` };
}

export function codeStepHeading(email: string): Heading {
    return {
        title: VERIFY_EMAIL_HEADINGS.default.title,
        description: `We sent a ${CODE_LENGTH}-digit code to ${email}. It expires in ${CODE_LIFETIME_MINUTES} minutes.`,
    };
}

// To an address that may be unknown or confirmed already: the server sends no code there, and can't say so.
export function maybeCodeStepHeading(email: string): Heading {
    return {
        title: VERIFY_EMAIL_HEADINGS.default.title,
        description: `If ${email} still needs confirming, a ${CODE_LENGTH}-digit code is on its way. It expires in ${CODE_LIFETIME_MINUTES} minutes.`,
    };
}

export function signInArrival(params: Record<string, string | string[] | undefined>): SignInArrival {
    if (params.reset)
        return 'reset';

    return params.ended ? 'ended' : null;
}
