// API response shapes and limits: the contract between backend and frontend, imported from "@frontpage/shared". Request
// bodies are Zod schemas in requests.ts. Dates are ISO 8601 UTC strings (or null); only `contentHtml` is HTML.

import type { MoodId } from './catalogue';
import type { CategoriesUndo, ReadUndo, SubscriptionUndo } from './requests';

export type DbStatus = 'connected' | 'error';

export interface HealthResponse {
    api: 'ok';
    database: DbStatus;
}

export type FeedFormat = 'rss2' | 'atom' | 'rss1';

export interface NormalizedItem {
    id: string;
    // Only for an item the feed gave no id, so `id` is its link: the id it gets when the feed's items share that link.
    sharedLinkId?: string;
    title: string;
    url: string | null;
    author: string | null;
    publishedAt: string | null;
    updatedAt: string | null;
    summary: string;
    contentHtml: string;
    hasFullContent: boolean;
    // The feed sent nothing to read: no text, or only a link or two ("Comments").
    isLinkOnly: boolean;
    // The item's discussion on another site (RSS <comments>, Hacker News), or null.
    discussionUrl: string | null;
    imageUrl: string | null;
    categories: string[];
}

export interface NormalizedFeed {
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
}

export interface FeedCacheValidators {
    etag: string | null;
    lastModified: string | null;
}

export interface FeedRedirect {
    permanent: boolean;
    from: string;
    to: string;
}

export type FeedErrorCode = 'invalid_url' | 'blocked_url' | 'timeout' | 'network' | 'http_4xx' | 'http_5xx' | 'not_a_feed' | 'parse_error' | 'too_large';

export type ApiErrorCode =
    | FeedErrorCode
    | 'not_found'
    | 'not_an_image'
    | 'busy'
    | 'bad_request'
    | 'payload_too_large'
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
    | 'subscription_not_found'
    | 'item_not_found'
    | 'image_not_found'
    | 'device_not_found'
    | 'undo_link_invalid'
    | 'old_email_taken'
    | 'old_email_started'
    | 'rate_limited'
    | 'internal_error';

export interface ApiErrorResponse<C extends string = ApiErrorCode> {
    error: {
        code: C;
        message: string;
        retryable: boolean;
        // A feed server's own HTTP status, when the error is about its answer; never this response's status.
        upstreamStatus?: number;
        subscriptionId?: string;
    };
}

export interface SessionUser {
    id: string;
    name: string;
    email: string;
    emailVerified: boolean;
    image: string | null;
    // When any of it last changed.
    updatedAt: string;
}

export type SessionResponse = {
    user: SessionUser;
    session: { id: string; expiresAt: string };
} | null;

// How a page draws its items. The default for a new reader is 'list'.
export const PAGE_LAYOUTS = ['list', 'media', 'cards'] as const;

export type PageLayout = (typeof PAGE_LAYOUTS)[number];

// What an account is shown once: the welcome, the tours and the tips.
export const HINTS = ['welcome', 'tour-front-page', 'tour-article', 'tour-subscriptions', 'tip-discover', 'tip-category', 'tip-feed', 'tip-add-feed'] as const;

export type Hint = (typeof HINTS)[number];

// `layout` is All items' layout, always set; `uncategorizedLayout` null means it uses All items'.
export interface Preferences {
    layout: PageLayout;
    uncategorizedLayout: PageLayout | null;
    // False while `layout` is only the default: the reader never picked one.
    isLayoutPicked: boolean;
    seen: Hint[];
}

export interface PreferencesResponse {
    preferences: Preferences;
}

// A tablet counts as a phone.
export type DeviceKind = 'computer' | 'phone' | 'unknown';

/** A browser the reader is signed in on: one per session. */
export interface Device {
    id: string;
    // "Firefox on Linux", or null for a browser we don't know.
    name: string | null;
    kind: DeviceKind;
    // Where it signed in from, not where it is now.
    ipAddress: string | null;
    signedInAt: string;
    // Accurate to a day: sessions are renewed at most that often.
    lastActiveAt: string;
    isCurrent: boolean;
}

export interface DeviceListResponse {
    // This device first, then the most recently active.
    devices: Device[];
}

// The old address has its account back. `passwordToken` is what a reset link carries: the account has no password now.
export interface EmailUndoResponse {
    email: string;
    passwordToken: string;
}

export type FeedHealth = 'active' | 'stale' | 'error' | 'dead';

export interface Subscription {
    id: string;
    feedId: string;
    url: string;
    // The reader's custom title, else the feed's own.
    title: string;
    // The reader's rename, or the catalogue's title when a feed followed there calls itself something else.
    customTitle: string | null;
    // Its address part (/feed/the-verge): from `title`, follows the reader's renames, never the feed's own.
    slug: string;
    feedTitle: string;
    siteUrl: string | null;
    // Our link to the feed's stored icon, or null.
    iconUrl: string | null;
    // null means Uncategorized.
    categoryId: string | null;
    health: FeedHealth;
    lastSuccessAt: string | null;
    lastFetchedAt: string | null;
    // `upstreamStatus` is the feed server's HTTP status (null for a timeout or network error); `retryable` means likely temporary.
    lastError: { code: FeedErrorCode; message: string; upstreamStatus: number | null; retryable: boolean } | null;
    createdAt: string;
    // Its place among the reader's pinned categories and feeds (lowest first); null when not pinned.
    pinPosition: number | null;
    // The feed's own layout; null means it uses its category's, else All items'.
    layout: PageLayout | null;
}

// One subscription on its own (subscribe, update, retry) also carries the feed's description; lists leave it out.
export interface SubscriptionDetail extends Subscription {
    description: string | null;
}

export interface SubscriptionResponse {
    subscription: SubscriptionDetail;
}

// POST /api/subscriptions. `foundOn`: the web page whose feed link was followed, when the URL given was a page.
export interface SubscribeResponse extends SubscriptionResponse {
    foundOn: string | null;
}

// POST /api/subscriptions/catalogue. `subscriptions` has every feed asked for, in that order, new or already followed,
// unless it was removed meanwhile; `newCategoryIds` and `newSubscriptionIds` are what this request made.
export interface FollowCatalogueResponse {
    subscriptions: Subscription[];
    newCategoryIds: string[];
    newSubscriptionIds: string[];
}

export interface SubscriptionListResponse {
    subscriptions: Subscription[];
}

export interface SetLayoutsResponse {
    // The ids it changed, or that had the layout already.
    updated: string[];
}

export interface RemoveSubscriptionsResponse {
    // null when more than MAX_UNDO_ENTRIES feeds were removed.
    undo: SubscriptionUndo | null;
    // More read marks went than an undo holds, so it has none.
    areMarksLost: boolean;
}

// `subscriptions` are the ones back (or already back); `failed` names the rest and why.
export interface RestoreSubscriptionsResponse {
    subscriptions: Subscription[];
    failed: { id: string; code: 'already_subscribed' | 'feed_not_found' | 'subscription_exists' }[];
}

export type CategoryColor = (typeof CATEGORY_COLORS)[number];

// A reader's category. `color` null means "No color"; categories sort by `position`, then `id`.
export interface Category {
    id: string;
    name: string;
    // Its address part (/category/tech-news): from the name, follows renames, unique among the reader's categories.
    slug: string;
    color: CategoryColor | null;
    position: number;
    // Its place among the reader's pinned categories and feeds (lowest first); null when not pinned.
    pinPosition: number | null;
    // The category's own layout; null means it uses All items'.
    layout: PageLayout | null;
}

// Counts follow the same read rule as GET /api/items/counts. `uncategorized` is null when every feed has a category.
// `itemTotal` counts every item, read or not: 0 means the reader has nothing to be caught up on. `feeds` has every
// followed feed's unread count, for the sidebar's feed rows.
export interface CategoryListResponse {
    categories: (Category & { unread: number })[];
    uncategorized: { unread: number } | null;
    feeds: { feedId: string; unread: number }[];
    unreadTotal: number;
    itemTotal: number;
}

// GET /api/categories: the list, and the counts its numbers come from (GET /api/items/counts's answer), so a page that
// needs both asks once.
export interface CategoriesResponse extends CategoryListResponse {
    counts: ItemCountsResponse;
}

export interface CategoryResponse {
    category: Category;
}

export interface DeleteCategoriesResponse {
    // null when the categories held more than MAX_UNDO_ENTRIES feeds in total.
    undo: CategoriesUndo | null;
}

// `categories` are the ones back (or already back), at their final positions; `failed` names the rest and why.
export interface RestoreCategoriesResponse {
    categories: Category[];
    failed: { id: string; code: 'category_name_taken' | 'category_exists' }[];
}

export type ItemOrder = 'newest' | 'oldest';

// Same rules as a Subscription's `title`, `iconUrl` and `categoryId`.
export interface ItemFeed {
    id: string;
    title: string;
    // Its address part (/feed/the-verge): the reader's subscription slug; for guests, the catalogue title slugged.
    slug: string;
    iconUrl: string | null;
    categoryId: string | null;
    health: FeedHealth;
    // The language its articles are written in, as a tag for `lang` ("fr", "pt-BR"); null when the feed gives none.
    language: string | null;
}

export interface ItemSummary {
    id: string;
    // Its address part (/feed/the-verge/x7Kp2mQa): 8 base58 characters, never changes.
    shortId: string;
    feed: ItemFeed;
    title: string;
    url: string | null;
    author: string | null;
    summary: string;
    // Our signed thumbnail link, or null.
    imageUrl: string | null;
    publishedAt: string | null;
    // What lists sort by: `publishedAt`, else when the article was first seen.
    sortAt: string;
    // When Frontpage first stored the item.
    firstSeenAt: string;
    hasFullContent: boolean;
    // The feed sent nothing to read: the row opens the article's site. In ItemDetail, judged on the body it sends.
    isLinkOnly: boolean;
    // The item's discussion on another site (Hacker News), or null.
    discussionUrl: string | null;
    isRead: boolean;
}

export interface ItemDetail extends ItemSummary {
    // Sanitized HTML whose images are our links.
    contentHtml: string;
    updatedAt: string | null;
    // Whole minutes to read it, at least 1.
    readingMinutes: number;
}

// The article next to another in a list; just enough for a row and a loading byline.
export interface ItemNeighbour {
    id: string;
    shortId: string;
    title: string;
    sortAt: string;
    isRead: boolean;
    feed: { id: string; title: string; slug: string; iconUrl: string | null };
}

export interface ItemListResponse {
    items: ItemSummary[];
    // Opaque: send it back as `cursor` for the next page; null means there are no more.
    nextCursor: string | null;
    // Server time the page was read. Send the first page's value with "mark all as read", so newer items stay unread.
    asOf: string;
    // A feed list's first page only: whether its items carry pictures (null on other pages and lists).
    hasPictures: boolean | null;
}

export interface ItemResponse {
    item: ItemDetail;
    // The neighbours in the list the reader came from; null at either end, and both null when the item isn't in that list.
    newer: ItemNeighbour | null;
    older: ItemNeighbour | null;
}

export interface ItemCount {
    items: number;
    unread: number;
}

export interface ItemCountsResponse {
    total: ItemCount;
    categories: (ItemCount & { categoryId: string | null })[];
    feeds: FeedItemCount[];
}

export interface FeedItemCount extends ItemCount {
    feedId: string;
    categoryId: string | null;
}

// What a write answers with: the counts of just the feeds it changed. Swap them into the full counts from
// GET /api/items/counts, then add up categories and the total again.
export interface ChangedCounts {
    feeds: FeedItemCount[];
}

export interface MarkItemsReadResponse {
    // The ids that were changed; ids outside the reader's feeds are skipped.
    updated: string[];
    counts: ChangedCounts;
}

export interface MarkAllReadResponse {
    asOf: string;
    // null when the change was too large to undo.
    undo: ReadUndo | null;
    counts: ChangedCounts;
}

export interface UndoMarkAllReadResponse {
    counts: ChangedCounts;
}

export const MAX_CUSTOM_TITLE_LENGTH = 200;

// The brand fields a category may take; the frontend's FIELDS draw them.
export const CATEGORY_COLORS = ['lemon', 'coral', 'sky', 'leaf', 'lilac', 'tangerine', 'aqua', 'rose'] as const;

export const MAX_CATEGORY_NAME_LENGTH = 50;

export const MAX_CATEGORIES = 100;

// How far back the signed-out catalogue shows items.
export const GUEST_WINDOW_DAYS = 30;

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

// How long a feed that nobody follows any more is kept, with its articles. The privacy page says it too.
export const UNUSED_FEED_DAYS = 30;

// The most categories and feeds one reader can pin together.
export const MAX_PINS = 50;

// Unicode's "Cc" group: U+0000–001F and U+007F–009F (NUL, tab, newline, …).
const CONTROL_CHARACTER = /\p{Cc}/u;

// A letter, number, punctuation mark or symbol (emoji are symbols).
const VISIBLE_CHARACTER = /[\p{L}\p{N}\p{P}\p{S}]/u;

// A category name, feed title or reader's name that shows as text: no control characters and at least one visible character. The API
// refuses the rest (a name of only zero-width spaces is a blank row); forms check it before sending.
export function isReadableName(text: string): boolean {
    return !CONTROL_CHARACTER.test(text) && VISIBLE_CHARACTER.test(text);
}

// A catalogue feed for guests: the catalogue's title and category slug.
export interface GuestFeedSummary {
    id: string;
    title: string;
    // Its address part (/feed/bon-appetit): the catalogue title slugged; the 97 titles give 97 slugs.
    slug: string;
    categoryId: string;
    siteUrl: string | null;
    iconUrl: string | null;
    // The catalogue's one line about the feed.
    description: string;
    // Its last 5 or more checks all failed.
    isFailing: boolean;
}

export interface GuestFeedListResponse {
    feeds: GuestFeedSummary[];
}

// A catalogue feed's article as Discover and the welcome show it; an ItemSummary with less.
export interface DiscoverStory {
    // Splits stories of the same time, highest first, as the front page does.
    id: string;
    shortId: string;
    title: string;
    summary: string;
    // Our signed thumbnail link, or null.
    imageUrl: string | null;
    url: string | null;
    sortAt: string;
    // Nothing to read here: it opens `url`.
    isLinkOnly: boolean;
}

export interface DiscoverFeed extends GuestFeedSummary {
    // Over 100 articles a day, averaged over 7 days.
    isBusy: boolean;
    // The one a card shows, from its newest 6: with a photo and a summary, else with a summary, else the newest.
    featured: DiscoverStory | null;
    // The newest 3, newest first, with an empty `summary`.
    newest: DiscoverStory[];
}

// `feeds` go by rank, the best first; a failing feed is left out, so `isFailing` is always false here.
export interface DiscoverCategory {
    id: string;
    mood: MoodId;
    name: string;
    color: CategoryColor;
    feeds: DiscoverFeed[];
}

export interface DiscoverResponse {
    // In the order of MOODS, and of each mood's `categories`.
    categories: DiscoverCategory[];
}
