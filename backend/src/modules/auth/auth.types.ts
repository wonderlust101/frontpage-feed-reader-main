import type { Auth } from './auth.service';

export type AuthSession = NonNullable<Awaited<ReturnType<Auth['api']['getSession']>>>;

export type AuthUser = AuthSession['user'];
