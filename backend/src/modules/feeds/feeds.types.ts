export interface IngestOptions {
    /** The time of the fetch; tests pass a fixed one. */
    now?: Date;
    /** A reader's retry: records the result but leaves the failure count and the schedule alone. */
    manual?: boolean;
    /** A reader trying to follow it, in less time than the background allows: a failure leaves the stored feed as it was. */
    isTrial?: boolean;
    /** Stops the fetch, e.g. when a reader cancels subscribing; it then rejects with the signal's reason. */
    signal?: AbortSignal;
    /** Another download timeout than FEED_FETCH_TIMEOUT_MS: shorter for a guessed feed address, longer in the background. */
    timeoutMs?: number;
}

export interface IngestResult {
    feedId: string;
    url: string;
    notModified: boolean;
    /** Items added; 0 on a 304, like `updated` and `unchanged`. */
    inserted: number;
    updated: number;
    unchanged: number;
    /** The URL the feed was stored under before a permanent redirect moved it. */
    movedFrom: string | null;
    /** The duplicate feed a permanent redirect merged away. */
    mergedFeedId: string | null;
    warnings: string[];
}
