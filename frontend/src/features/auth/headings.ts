// A step whose mood differs from its page's (a sent link, an expired one) carries its own panel text, so the Lemon
// panel never cheers beside bad news. A plain module, so server pages and client forms can both import it.

import { CODE_LENGTH, CODE_LIFETIME_MINUTES } from '@frontpage/shared';

export interface PanelText { headline: string; line: string }

export interface Heading { title: string; description: string; panel?: PanelText }

export type SignInArrival = 'reset' | null;

export const SIGN_IN_HEADINGS = {
    default: { title: 'Sign In', description: 'Good to see you again. Your front page is waiting.' },
    reset: { title: 'Password Changed', description: 'Your new password is set. Sign in with it and you’re back.' },
} satisfies Record<string, Heading>;

export const SIGN_UP_HEADING = {
    title: 'Create Account',
    description: 'It takes a minute. Your feeds, categories and saved posts follow you to every device.',
} satisfies Heading;

export const FORGOT_PASSWORD_HEADINGS = {
    default: { title: 'Forgot Your Password?', description: 'No problem. Tell us your email and we’ll send you a reset link.' },
    // From the "password changed" email's "Wasn't you?": the reader fears a break-in, so nothing here says "no problem".
    secure: {
        title: 'Lock Your Account Back Down',
        description: 'Confirm your email and we’ll send a link. Choosing a new password signs everyone else out.',
        panel: { headline: 'Back in\nYour Hands.', line: 'A new password signs everyone else out.' },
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
} satisfies Record<string, Heading>;

export const VERIFY_EMAIL_HEADINGS = {
    default: { title: 'Confirm Your Email', description: 'Just checking it’s really you, so you can always get back in.' },
    emailStep: { title: 'Where Should the Code Go?', description: `Pop in your email and we’ll send ${CODE_LENGTH} digits over.` },
} satisfies Record<string, Heading>;

export const CHANGE_PASSWORD_HEADINGS = {
    default: { title: 'Change Your Password', description: 'Pick one you don’t use anywhere else. Your feeds stay exactly as they are.' },
    changed: { title: 'Password Changed', description: 'Your new password is set. Use it next time you sign in.' },
} satisfies Record<string, Heading>;

export function codeStepHeading(email: string): Heading {
    return {
        title: VERIFY_EMAIL_HEADINGS.default.title,
        description: `We sent a ${CODE_LENGTH}-digit code to ${email}. It expires in ${CODE_LIFETIME_MINUTES} minutes.`,
    };
}

export function signInArrival(params: Record<string, string | string[] | undefined>): SignInArrival {
    return params.reset ? 'reset' : null;
}
