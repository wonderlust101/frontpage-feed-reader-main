// One stub of the auth client for every test file. Bun's mock.module lasts the whole run, so two files with their own,
// partial stubs broke each other depending on which ran first. Nothing reaches a network.

import { mock } from 'bun:test';

interface AuthAnswer { data: unknown; error: { status: number; code?: string } | null }

type Answer = AuthAnswer | (() => Promise<AuthAnswer>);

// What the auth server answers the next request (a function holds it, or fails it); each test sets it.
export const authServer: { answer: Answer } = { answer: { data: null, error: null } };

// What getSession answers (a live session or none); a test sets it.
export const authSession: { answer: AuthAnswer } = { answer: { data: null, error: null } };

// The account changes sent, in order; a test that reads them empties it first.
export const authChanges: { route: 'updateUser' | 'changePassword'; body: unknown }[] = [];

mock.module('../../src/features/auth/auth-client', () => ({
    authClient: {
        signIn: { email: answer },
        signOut: answer,
        getSession: async () => authSession.answer,
        updateUser: (body: unknown) => change('updateUser', body),
        changePassword: (body: unknown) => change('changePassword', body),
    },
    sendVerificationCode: async () => ({ data: null, failure: null }),
}));

async function answer(): Promise<AuthAnswer> {
    return typeof authServer.answer === 'function' ? authServer.answer() : authServer.answer;
}

function change(route: 'updateUser' | 'changePassword', body: unknown): Promise<AuthAnswer> {
    authChanges.push({ route, body });

    return answer();
}
