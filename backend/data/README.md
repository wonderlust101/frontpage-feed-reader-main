# Sample Data: Feeds & Edge Cases

## Files

| File                                               | Format   | Purpose                                                                                                                       |
| -------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `packages/shared/data/frontpage-sample-feeds.json` | JSON     | The guest catalogue: 97 feeds in categories, plus `edgeCases`. The only copy; code reads it via `@frontpage/shared/catalogue` |
| `frontpage-sample-feeds.opml` (here)               | OPML 2.0 | The same list as a subscription import file, for testing OPML import                                                          |

The catalogue moved to `packages/shared/data/` so the frontend and backend read one copy; this folder keeps only the OPML file. After editing the JSON, run `bun run seed:guest` (see the root README's Guest catalogue).

The OPML file also carries import edge cases at its end that the JSON doesn't: a duplicate of a listed feed, a dead URL, an outline with no `type`, lowercase `xmlurl`/`htmlurl`, nested categories, and an outline with only `xmlUrl`. A robust import adds the valid feeds once, reports the dead one, and handles the rest.

Each entry under `edgeCases` has an `edgeCase` field (`dead_url`, `duplicate`, `blocks_readers`). `bun run test:live` checks every catalogue feed and that each edge case fails as named.

**List changes, 2026-12-16 (FRR-105):** It's Nice That moved to its FeedBurner feed. Kotaku's feed answers 403 to feed readers and Travel + Leisure's answers 403 or 404, so both became `blocks_readers` edge cases. Harvard Health was removed: its site no longer offers a feed.

## Fixtures

`bun run fixtures:feeds` saves every catalogue feed into `test/fixtures/feeds/curated/`, so tests run offline. A feed that can't be fetched (paywall, bot wall) is left out; the manifest lists what was saved.

**Note:** Feed content changes over time. Don't hardcode expectations about specific articles or item counts.
