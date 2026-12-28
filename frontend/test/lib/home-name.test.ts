import { describe, expect, test } from 'bun:test';
import { Glob } from 'bun';
import { join } from 'node:path';
import { SHELL_SECTIONS } from '@/app/(app)/_components/shell-fallback';
import { buildResultGroups } from '@/components/app-shell/search/search-results';
import { HOME_NAME, inList } from '@/lib/home-name';

const SRC = join(import.meta.dir, '../../src/');

function search(query: string) {
    const nothing = { commands: [], categories: [], sources: [], searchResults: null, scopeHref: null, currentCategoryHref: null };

    return buildResultGroups({ ...nothing, query, views: SHELL_SECTIONS })
        .flatMap((group) => group.options.map((option) => option.title));
}

describe('the home page’s name', () => {
    test('home takes "on", every other list "in"', () => {
        expect(inList(HOME_NAME)).toBe('on Front Page');
        expect(inList('Science')).toBe('in Science');
    });

    test('search finds it by its name and by its old words', () => {
        for (const query of ['all items', 'feeds', 'front'])
            expect(search(query)).toEqual(['Front Page']);
    });

    // The transpiler drops comments, so only strings and page text are left.
    test('nothing a reader sees says "All items", in any case', async () => {
        const stale: string[] = [];

        for await (const path of new Glob('**/*.{ts,tsx}').scan(SRC)) {
            // Its search keyword is the old name, on purpose.
            if (path === 'lib/home-name.ts')
                continue;

            const code = new Bun.Transpiler({ loader: path.endsWith('x') ? 'tsx' : 'ts' }).transformSync(await Bun.file(join(SRC, path)).text());

            if (/all items/i.test(code))
                stale.push(path);
        }

        expect(stale).toEqual([]);
    });
});
