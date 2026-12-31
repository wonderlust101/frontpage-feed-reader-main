// One stub of the auth client for every test file. Bun's mock.module lasts the whole run, so two files with their own,
// partial stubs broke each other depending on which ran first. Nothing reaches a network.

import { afterEach, mock } from 'bun:test';
import type { AuthFailure } from '../../src/features/auth/auth-request';

// `wait`: the seconds a 429 asks for, in the header the API sends.
interface AuthAnswer { data: unknown; error: { status: number; code?: string } | null; wait?: number }

interface FetchOptions { onError: (context: { response: Response }) => void; signal: AbortSignal; query?: { reader: string } }

type Answer = AuthAnswer | (() => Promise<AuthAnswer>);

type ChangeRoute = 'signIn' | 'signUp' | 'requestPasswordReset' | 'updateUser' | 'changePassword' | 'deleteUser' | 'verifyEmail' | 'requestEmailChange' | 'changeEmail' | 'resetPassword';

// What the auth server answers the next request (a function holds it, or fails it); each test sets it.
export const authServer: { answer: Answer } = { answer: { data: null, error: null } };

// What getSession answers (a live session or none); a test sets it. `limit`: the time limit the last one was asked with.
// `isPending`: useSession is asking, as it does again on each return to the tab.
export const authSession: { answer: AuthAnswer; isPending: boolean; limit?: AbortSignal } = { answer: { data: null, error: null }, isPending: false };

// Why a code can't be sent (null: it is), which a test sets, and the addresses one was asked for.
export const codeSending: { failure: AuthFailure | null; askedFor: string[] } = { failure: null, askedFor: [] };

// What was sent, in order: signing in and up, and the account changes.
export const authChanges: { route: ChangeRoute; body: unknown }[] = [];

// Whose page each of them came from, in the same order.
export const changedFrom: (string | undefined)[] = [];

// After every test of every file (register-dom.ts loads this first): a reader left signed in would be in the next file too.
afterEach(() => {
    authServer.answer = { data: null, error: null };
    authSession.answer = { data: null, error: null };
    authSession.isPending = false;
    authChanges.length = 0;
    changedFrom.length = 0;
    codeSending.failure = null;
    codeSending.askedFor.length = 0;
});

mock.module('../../src/features/auth/auth-client', () => ({
    authClient: {
        signIn: { email: (body: unknown, options: FetchOptions) => change('signIn', body, options) },
        signUp: { email: (body: unknown, options: FetchOptions) => change('signUp', body, options) },
        signOut: answer,
        getSession: async (_: unknown, options?: FetchOptions) => {
            authSession.limit = options?.signal;

            return authSession.answer;
        },
        useSession: () => ({ data: authSession.answer.data, isPending: authSession.isPending }),
        updateUser: (body: unknown, options: FetchOptions) => change('updateUser', body, options),
        changePassword: (body: unknown, options: FetchOptions) => change('changePassword', body, options),
        deleteUser: (body: unknown, options: FetchOptions) => change('deleteUser', body, options),
        requestPasswordReset: (body: unknown, options: FetchOptions) => change('requestPasswordReset', body, options),
        resetPassword: (body: unknown, options: FetchOptions) => change('resetPassword', body, options),
        emailOtp: {
            verifyEmail: (body: unknown, options: FetchOptions) => change('verifyEmail', body, options),
            requestEmailChange: (body: unknown, options: FetchOptions) => change('requestEmailChange', body, options),
            changeEmail: (body: unknown, options: FetchOptions) => change('changeEmail', body, options),
        },
    },
    sendVerificationCode: async (email: string) => {
        codeSending.askedFor.push(email);

        return { data: null, failure: codeSending.failure };
    },
}));

async function answer(): Promise<AuthAnswer> {
    return typeof authServer.answer === 'function' ? authServer.answer() : authServer.answer;
}

async function change(route: ChangeRoute, body: unknown, options: FetchOptions): Promise<AuthAnswer> {
    authChanges.push({ route, body });
    changedFrom.push(options.query?.reader);

    const given = await answer();

    if (given.error)
        options.onError({ response: new Response(null, { status: given.error.status, headers: given.wait ? { 'X-Retry-After': String(given.wait) } : {} }) });

    return given;
}
