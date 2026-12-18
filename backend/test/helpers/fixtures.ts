import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { CuratedFixture } from '../../src/scripts/snapshot-feeds';

export const FIXTURES_DIR = join(import.meta.dir, '../fixtures/feeds');

/** The manifest src/scripts/snapshot-feeds.ts writes for the saved copies of the catalogue's feeds. */
export const curatedFixtures: CuratedFixture[] = JSON.parse(readFileSync(join(FIXTURES_DIR, 'curated/manifest.json'), 'utf8'));

/** The same for the quality set: the problem feeds, plus the regression inputs the tests below pick by slug. */
export const qualityFixtures: CuratedFixture[] = JSON.parse(readFileSync(join(FIXTURES_DIR, 'quality/manifest.json'), 'utf8'));

/**
 * The raw bytes of a fixture file.
 *
 * @param path - Its path under test/fixtures/feeds/, e.g. 'odd/xss.xml'.
 * @returns The bytes, as saved.
 */
export function readFixture(path: string): Uint8Array {
    return new Uint8Array(readFileSync(join(FIXTURES_DIR, path)));
}
