// API request and response shapes: the contract between backend and frontend, imported from "@frontpage/shared".
// Dates are ISO 8601 UTC strings (or null); only `contentHtml` is HTML (sanitized), all other text is plain.

export type DbStatus = 'connected' | 'skipped' | 'error';

export type HealthResponse = {
    api: 'ok';
    database: DbStatus;
};

export type FeedFormat = 'rss2' | 'atom' | 'rss1';

export type NormalizedItem = {
    id: string;
    title: string;
    url: string | null;
    author: string | null;
    publishedAt: string | null;
    updatedAt: string | null;
    summary: string;
    contentHtml: string;
    hasFullContent: boolean;
    imageUrl: string | null;
    categories: string[];
};

export type NormalizedFeed = {
    url: string;
    requestedUrl: string;
    format: FeedFormat;
    title: string;
    description: string | null;
    siteUrl: string;
    imageUrl: string | null;
    language: string | null;
    updatedAt: string | null;
    items: NormalizedItem[];
    warnings: string[];
};

export type FeedCacheValidators = {
    etag: string | null;
    lastModified: string | null;
};

export type FeedRedirect = {
    permanent: boolean;
    from: string;
    to: string;
};

export type FetchFeedResponse = {
    feed: NormalizedFeed;
    fetchedAt: string;
    notModified: boolean;
    cache: FeedCacheValidators;
    redirect: FeedRedirect | null;
};

export type FeedErrorCode = 'invalid_url' | 'blocked_url' | 'timeout' | 'network' | 'http_4xx' | 'http_5xx' | 'not_a_feed' | 'parse_error' | 'too_large';

export type ApiErrorCode =
    | FeedErrorCode
    | 'not_found'
    | 'bad_request'
    | 'invalid_json'
    | 'unauthorized'
    | 'already_subscribed'
    | 'category_not_found'
    | 'category_name_taken'
    | 'category_limit_reached'
    | 'categories_changed'
    | 'category_exists'
    | 'subscription_exists'
    | 'subscription_limit_reached'
    | 'pin_limit_reached'
    | 'pins_changed'
    | 'feed_not_found'
    | 'rate_limited'
    | 'database_unavailable'
    | 'internal_error';

export type ApiErrorResponse<C extends string = ApiErrorCode> = {
    error: {
        code: C;
        message: string;
        retryable: boolean;
        status?: number;
        subscriptionId?: string;
    };
};

export type FeedErrorResponse = ApiErrorResponse<FeedErrorCode>;

export type SessionUser = {
    id: string;
    name: string;
    email: string;
    emailVerified: boolean;
    image: string | null;
};

export type SessionResponse = {
    user: SessionUser;
    session: { id: string; expiresAt: string };
} | null;

export type FeedHealth = 'active' | 'stale' | 'error' | 'dead';

export type Subscription = {
    id: string;
    feedId: string;
    url: string;
    // The reader's custom title, else the feed's own.
    title: string;
    customTitle: string | null;
    feedTitle: string;
    siteUrl: string | null;
    // The feed's image, else the site's /favicon.ico, unchecked: hide it if it fails to load.
    iconUrl: string | null;
    // null means Uncategorized.
    categoryId: string | null;
    health: FeedHealth;
    lastSuccessAt: string | null;
    lastFetchedAt: string | null;
    // `status` is the feed server's HTTP status (null for a timeout or network error); `retryable` means likely temporary.
    lastError: { code: FeedErrorCode; message: string; status: number | null; retryable: boolean } | null;
    createdAt: string;
    // Its place among the reader's pinned categories and feeds (lowest first); null when not pinned.
    pinPosition: number | null;
};

// One subscription on its own (subscribe, update, retry) also carries the feed's description; lists leave it out.
export type SubscriptionDetail = Subscription & {
    description: string | null;
};

export type SubscriptionResponse = {
    subscription: SubscriptionDetail;
};

export type SubscriptionListResponse = {
    subscriptions: Subscription[];
};

export type SubscribeRequest = {
    url: string;
    categoryId?: string | null;
};

export type UpdateSubscriptionRequest = {
    customTitle?: string | null;
    categoryId?: string | null;
};

// Moves every listed subscription to one category (null = Uncategorized), or none of them.
export type MoveSubscriptionsRequest = {
    ids: string[];
    categoryId: string | null;
};

export type RemoveSubscriptionsRequest = {
    ids: string[];
};

// A removed subscription as it was; `readCutoff` and `createdAt` keep Postgres's microseconds.
export type RemovedSubscription = {
    id: string;
    feedId: string;
    customTitle: string | null;
    categoryId: string | null;
    readCutoff: string | null;
    createdAt: string;
    pinPosition: number | null;
};

// What removing feeds deleted: the subscriptions and the reader's read marks on them. POST it unchanged to
// /api/subscriptions/restore to undo.
export type SubscriptionUndo = {
    subscriptions: RemovedSubscription[];
    marks: ReadUndo['marks'];
};

export type RemoveSubscriptionsResponse = {
    // null when more than MAX_UNDO_ENTRIES feeds or read marks were removed.
    undo: SubscriptionUndo | null;
};

// `subscriptions` are the ones back (or already back); `failed` names the rest and why.
export type RestoreSubscriptionsResponse = {
    subscriptions: Subscription[];
    failed: { id: string; code: 'already_subscribed' | 'feed_not_found' | 'subscription_exists' }[];
};

export type CategoryColor = (typeof CATEGORY_COLORS)[number];

// A reader's category. `color` null means "No color"; categories sort by `position`, then `id`.
export type Category = {
    id: string;
    name: string;
    color: CategoryColor | null;
    position: number;
    // Its place among the reader's pinned categories and feeds (lowest first); null when not pinned.
    pinPosition: number | null;
};

// Counts follow the same read rule as GET /api/items/counts. `uncategorized` is null when every feed has a category.
// `itemTotal` counts every item, read or not: 0 means the reader has nothing to be caught up on. `feeds` has every
// followed feed's unread count, for the sidebar's feed rows.
export type CategoryListResponse = {
    categories: (Category & { unread: number })[];
    uncategorized: { unread: number } | null;
    feeds: { feedId: string; unread: number }[];
    unreadTotal: number;
    itemTotal: number;
};

// A pinned category, or a pinned feed by the reader's subscription id.
export type PinTarget = {
    type: 'category' | 'feed';
    id: string;
};

// POST /api/pins (pin, after the last pin), POST /api/pins/delete (unpin) and PUT /api/pins/order (every pinned
// target, in the new order).
export type PinsRequest = {
    pins: PinTarget[];
};

export type CategoryResponse = {
    category: Category;
};

export type CreateCategoryRequest = {
    name: string;
    color?: CategoryColor | null;
};

export type UpdateCategoryRequest = {
    name?: string;
    color?: CategoryColor | null;
};

// Every one of the reader's category ids, in the new order.
export type ReorderCategoriesRequest = {
    ids: string[];
};

// What deleting a category changed. To undo, POST it to /api/categories/restore inside a CategoriesUndo.
export type CategoryUndo = {
    category: Category;
    feedIds: string[];
};

export type DeleteCategoryResponse = {
    // null when the category held more than MAX_UNDO_ENTRIES feeds.
    undo: CategoryUndo | null;
};

export type DeleteCategoriesRequest = {
    ids: string[];
};

// One or more deleted categories, as POST /api/categories/restore takes them. `deleted` lists them in the order they
// were deleted, oldest first: two that ended up with the same position are put back in their original order that way.
export type CategoriesUndo = {
    deleted: CategoryUndo[];
};

export type DeleteCategoriesResponse = {
    // null when the categories held more than MAX_UNDO_ENTRIES feeds in total.
    undo: CategoriesUndo | null;
};

// `categories` are the ones back (or already back), at their final positions; `failed` names the rest and why.
export type RestoreCategoriesResponse = {
    categories: Category[];
    failed: { id: string; code: 'category_name_taken' | 'category_exists' }[];
};

export type ItemOrder = 'newest' | 'oldest';

export type ItemListParams = {
    feed?: string;
    category?: string;
    unread?: boolean;
    order?: ItemOrder;
    limit?: number;
    cursor?: string;
};

// Same rules as a Subscription's `title`, `iconUrl` and `categoryId`.
export type ItemFeed = {
    id: string;
    title: string;
    iconUrl: string | null;
    categoryId: string | null;
    health: FeedHealth;
};

export type ItemSummary = {
    id: string;
    feed: ItemFeed;
    title: string;
    url: string | null;
    author: string | null;
    summary: string;
    imageUrl: string | null;
    publishedAt: string | null;
    // What lists sort by: `publishedAt`, else when the article was first seen.
    sortAt: string;
    hasFullContent: boolean;
    isRead: boolean;
};

export type ItemDetail = ItemSummary & {
    contentHtml: string;
    updatedAt: string | null;
};

export type ItemListResponse = {
    items: ItemSummary[];
    // Opaque: send it back as `cursor` for the next page; null means there are no more.
    nextCursor: string | null;
    // Server time the page was read. Send the first page's value with "mark all as read", so newer items stay unread.
    asOf: string;
};

export type ItemResponse = {
    item: ItemDetail;
};

export type ItemCount = {
    items: number;
    unread: number;
};

export type ItemCountsResponse = {
    total: ItemCount;
    categories: (ItemCount & { categoryId: string | null })[];
    feeds: FeedItemCount[];
};

export type FeedItemCount = ItemCount & {
    feedId: string;
    categoryId: string | null;
};

// What a write answers with: the counts of just the feeds it changed. Swap them into the full counts from
// GET /api/items/counts, then add up categories and the total again.
export type ChangedCounts = {
    feeds: FeedItemCount[];
};

export type MarkItemsReadRequest = {
    itemIds: string[];
    isRead: boolean;
};

export type MarkItemsReadResponse = {
    // The ids that were changed; ids outside the reader's feeds are skipped.
    updated: string[];
    counts: ChangedCounts;
};

// No feed and no category marks everything. `category` takes UNCATEGORIZED too.
export type MarkAllReadRequest = {
    feed?: string;
    category?: string;
    asOf?: string;
};

// What "mark all as read" changed. Send it back unchanged to undo; `readCutoff` keeps Postgres's microseconds.
export type ReadUndo = {
    asOf: string;
    cutoffs: { feedId: string; readCutoff: string | null }[];
    marks: { itemId: string; isRead: boolean }[];
};

export type MarkAllReadResponse = {
    asOf: string;
    // null when the change was too large to undo.
    undo: ReadUndo | null;
    counts: ChangedCounts;
};

export type UndoMarkAllReadResponse = {
    counts: ChangedCounts;
};

export const MAX_CUSTOM_TITLE_LENGTH = 200;

// The brand fields a category may take; the frontend's FIELDS draw them.
export const CATEGORY_COLORS = ['lemon', 'coral', 'sky', 'leaf', 'lilac', 'tangerine', 'aqua', 'rose'] as const;

export const MAX_CATEGORY_NAME_LENGTH = 50;

export const MAX_CATEGORIES = 100;

export const ITEM_PAGE_SIZE = 30;

export const MAX_ITEM_PAGE_SIZE = 100;

export const UNCATEGORIZED = 'uncategorized';

export const MAX_READ_BATCH = 100;

// Caps every undo (feeds, marks, cutoffs), so the largest one stays well inside the API's body limits.
export const MAX_UNDO_ENTRIES = 500;

// The most subscriptions one move or remove can take, so "select all" fits in one request.
export const MAX_SUBSCRIPTION_BATCH = 1000;

// The most feeds one reader can follow, which keeps the subscription list the app loads on every page bounded.
export const MAX_SUBSCRIPTIONS = 2000;

// The most categories and feeds one reader can pin together.
export const MAX_PINS = 50;

// Unicode's "Cc" group: U+0000–001F and U+007F–009F (NUL, tab, newline, …).
const CONTROL_CHARACTER = /\p{Cc}/u;

// A letter, number, punctuation mark or symbol (emoji are symbols).
const VISIBLE_CHARACTER = /[\p{L}\p{N}\p{P}\p{S}]/u;

// A category name or feed title that shows as text: no control characters and at least one visible character. The API
// refuses the rest (a name of only zero-width spaces is a blank row); forms check it before sending.
export function isReadableName(text: string): boolean {
    return !CONTROL_CHARACTER.test(text) && VISIBLE_CHARACTER.test(text);
}
