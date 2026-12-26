// Auth rules both sides must agree on: the API enforces them (Better Auth) and the frontend forms check and show them.
// Change them here only, so the forms never promise something the API rejects.

export const MAX_NAME_LENGTH = 100;

export const MIN_PASSWORD_LENGTH = 8;

export const MAX_PASSWORD_LENGTH = 128;

export const CODE_LENGTH = 6;

// Long enough for a slow inbox or a switch from phone to laptop.
export const CODE_LIFETIME_MINUTES = 10;

export const RESET_TOKEN_MINUTES = 60;
