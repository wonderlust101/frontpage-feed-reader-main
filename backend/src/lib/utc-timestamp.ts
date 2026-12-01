// UTC with up to microseconds, the form the API sends (e.g. "2026-03-01T10:00:00.123456Z"). Other forms that Date.parse
// accepts, like "1", would reach Postgres and fail there.
const UTC_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z$/;

// Also refuses dates that don't exist, like Feb 30, which Date would quietly roll over into March.
export function isUtcTimestamp(value: string): boolean {
    return UTC_TIMESTAMP.test(value) && new Date(value).toISOString().slice(0, 19) === value.slice(0, 19);
}
