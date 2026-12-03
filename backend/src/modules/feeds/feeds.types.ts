// Backend-only until an endpoint returns them. In IngestResult the item counts are 0 on a 304, and `mergedFeedId` is
// the duplicate feed a permanent redirect merged away.

export interface IngestOptions {
    now?: Date;
    // A reader's retry: records the result but leaves the failure count and the schedule alone.
    manual?: boolean;
}

export interface IngestResult {
    feedId: string;
    url: string;
    notModified: boolean;
    inserted: number;
    updated: number;
    unchanged: number;
    movedFrom: string | null;
    mergedFeedId: string | null;
    warnings: string[];
}
