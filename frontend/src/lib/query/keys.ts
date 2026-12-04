// The reader's lists in the query cache. Here, not in a feature: pins and mark-all-read change both, and a feature never
// imports another.

export const CATEGORIES_KEY = ['categories'] as const;

export const SUBSCRIPTIONS_KEY = ['subscriptions'] as const;

export type ListKey = typeof CATEGORIES_KEY | typeof SUBSCRIPTIONS_KEY;
