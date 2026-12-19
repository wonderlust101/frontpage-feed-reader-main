// One stub of the auth client for every test file. Bun's mock.module lasts the whole run, so two files with their own,
// partial stubs broke each other depending on which ran first. Nothing reaches a network.

import { mock } from 'bun:test';

interface AuthAnswer { data: unknown; error: { status: number; code?: string } | null }

// What the auth server answers the next sign-in or sign-out; each test sets it.
export const authServer: { answer: AuthAnswer } = { answer: { data: null, error: null } };

// What getSession answers (a live session or none); a test sets it.
export const authSession: { answer: AuthAnswer } = { answer: { data: null, error: null } };

mock.module('../../src/features/auth/auth-client', () => ({
    authClient: { signIn: { email: async () => authServer.answer }, signOut: async () => authServer.answer, getSession: async () => authSession.answer },
    sendVerificationCode: async () => ({ data: null, failure: null }),
}));
