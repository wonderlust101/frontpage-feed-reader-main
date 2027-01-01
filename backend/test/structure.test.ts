// Guards the layout described in test/README.md so the test folder and src/'s imports can't quietly drift.
// If this fails, move/rename the file it names, or fix the import it names (or update the README and this test together).

import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { curatedFixtures, FIXTURES_DIR } from './helpers/fixtures';

const TEST_DIR = import.meta.dir;
const SRC_DIR = join(TEST_DIR, '../src');

const ROOT_EXCEPTIONS = new Set(['setup.ts', 'README.md', 'structure.test.ts']);
const SPECIAL_DIRS = new Set(['helpers', 'fixtures', 'live', 'quality']);

// Type-only imports are erased when TypeScript compiles, so scanImports never reports them: only runtime imports count.
const transpiler = new Bun.Transpiler({ loader: 'ts' });

const allFiles = walk(TEST_DIR).map(relativePath);
const codeFiles = allFiles.filter((file) => !file.startsWith('fixtures/'));
const testFiles = codeFiles.filter((file) => file.endsWith('.test.ts'));

describe('test folder structure', () => {
    test('only known files sit at the root of test/', () => {
        const strays = codeFiles.filter((file) => !file.includes('/') && !ROOT_EXCEPTIONS.has(file) && !file.endsWith('.test.ts'));

        expect(strays).toEqual([]);
    });

    test('every unit/integration test mirrors a file in src/', () => {
        const orphans = testFiles
            .filter((file) => !SPECIAL_DIRS.has(file.split('/')[0]!) && !ROOT_EXCEPTIONS.has(file))
            .filter((file) => {
                const base = file.replace(/\.test\.ts$/, '');

                return !existsSync(join(SRC_DIR, `${base}.ts`)) && !existsSync(join(SRC_DIR, base, 'index.ts'));
            });

        expect(orphans).toEqual([]);
    });

    test('helpers/ holds no tests', () => {
        expect(testFiles.filter((file) => file.startsWith('helpers/'))).toEqual([]);
    });

    test('network tests live in live/ and are named *.live.test.ts', () => {
        const misnamed = testFiles.filter((file) => file.startsWith('live/') !== file.endsWith('.live.test.ts'));

        expect(misnamed).toEqual([]);
    });

    test('live tests are opt-in (skipped unless LIVE_FEEDS is set)', () => {
        const ungated = testFiles
            .filter((file) => file.startsWith('live/'))
            .filter((file) => !readFileSync(join(TEST_DIR, file), 'utf8').includes('skipIf(!process.env.LIVE_FEEDS)'));

        expect(ungated).toEqual([]);
    });

    test('code files are TypeScript', () => {
        expect(codeFiles.filter((file) => !file.endsWith('.ts') && !file.endsWith('.md') && !file.endsWith('.test.ts.snap'))).toEqual([]);
    });
});

describe('feed fixtures', () => {
    test('only curated/, odd/ and quality/ exist', () => {
        expect(readdirSync(FIXTURES_DIR).sort()).toEqual(['curated', 'odd', 'quality']);
    });

    test('curated manifest and files match one-to-one', () => {
        const listed = curatedFixtures.map((fixture) => fixture.file).sort();
        const onDisk = readdirSync(join(FIXTURES_DIR, 'curated'))
            .filter((file) => file !== 'manifest.json')
            .sort();

        expect(onDisk).toEqual(listed);
    });

    test('every odd fixture is used by at least one test', () => {
        const sources = testFiles.map((file) => readFileSync(join(TEST_DIR, file), 'utf8')).join('\n');
        const helperSources = codeFiles
            .filter((file) => file.startsWith('helpers/'))
            .map((file) => readFileSync(join(TEST_DIR, file), 'utf8'))
            .join('\n');
        const unused = readdirSync(join(FIXTURES_DIR, 'odd')).filter((file) => !sources.includes(`odd/${file}`) && !helperSources.includes(`odd/${file}`));

        expect(unused).toEqual([]);
    });
});

describe('routes', () => {
    // Two wait for an outside site, and signing devices out must work whatever else the account is doing.
    test('every write of a signed-in reader waits its turn (inTurn), except four', () => {
        const unlimited = walk(SRC_DIR)
            .filter((file) => file.endsWith('.routes.ts'))
            .sort()
            .map((file) => readFileSync(file, 'utf8'))
            .filter((source) => source.includes('router.use(requireAuth)'))
            .flatMap((source) => source.match(/router\.(post|put|patch|delete)\(.*$/gm) ?? [])
            .filter((route) => !route.includes('inTurn('));

        expect(unlimited).toEqual([
            "router.delete('/', signOutOtherDevicesController(db));",
            "router.delete('/:id', signOutDeviceController(db));",
            "router.post('/', subscribeRateLimit, subscribeController(db));",
            "router.post('/:id/retry', retryRateLimit, retrySubscriptionController(db));",
        ]);
    });
});

describe('src import rules', () => {
    // Each src file (path relative to src/) and the src files it imports at runtime.
    const srcImports = new Map(
        walk(SRC_DIR)
            .filter((file) => file.endsWith('.ts'))
            .map((file) => [srcPath(file), runtimeImports(file)]),
    );

    test('src has no import cycles', () => {
        expect(findCycles(srcImports)).toEqual([]);
    });

    test('leaf files (*.schema.ts, *.queries.ts, *.types.ts, config/, db/, lib/, errors.ts) import only other leaf files and packages', () => {
        const violations = [...srcImports].flatMap(([file, targets]) => (isLeaf(file) ? targets.filter((target) => !isLeaf(target)).map((target) => `${file} → ${target}`) : []));

        expect(violations).toEqual([]);
    });

    test('modules depend on each other in one direction (imports of another module\'s leaf files don\'t count)', () => {
        const moduleImports = new Map<string, string[]>();

        for (const [file, targets] of srcImports) {
            const from = moduleOf(file);

            for (const target of targets) {
                const to = moduleOf(target);

                if (from && to && from !== to && !isLeaf(target))
                    moduleImports.set(from, [...new Set([...(moduleImports.get(from) ?? []), to])]);
            }
        }

        expect(findCycles(moduleImports)).toEqual([]);
    });

    test('lib/ imports only lib/, errors.ts and packages', () => {
        const violations = [...srcImports].flatMap(([file, targets]) =>
            file.startsWith('lib/') ? targets.filter((target) => !target.startsWith('lib/') && target !== 'errors.ts').map((target) => `${file} → ${target}`) : [],
        );

        expect(violations).toEqual([]);
    });
});

// Every file under `dir`, at any depth.
function walk(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = join(dir, entry.name);

        return entry.isDirectory() ? walk(full) : [full];
    });
}

// A path relative to the test folder, always with forward slashes (also on Windows).
function relativePath(path: string): string {
    return relative(TEST_DIR, path).split(sep).join('/');
}

// A src file's path relative to src/, with forward slashes.
function srcPath(path: string): string {
    return relative(SRC_DIR, path).split(sep).join('/');
}

// The src files `file` imports at runtime, as src paths ('../db' → 'db/index.ts'); packages and JSON are left out.
function runtimeImports(file: string): string[] {
    return transpiler
        .scanImports(readFileSync(file, 'utf8'))
        .filter((entry) => entry.path.startsWith('.'))
        .flatMap((entry) => {
            const target = resolve(dirname(file), entry.path);
            const found = [`${target}.ts`, join(target, 'index.ts')].find((candidate) => existsSync(candidate));

            return found ? [srcPath(found)] : [];
        });
}

// Files anything may import: tables, shared queries and types, the database, framework-free helpers and the errors.
function isLeaf(path: string): boolean {
    return /\.(schema|queries|types)\.ts$/.test(path) || path.startsWith('config/') || path.startsWith('db/') || path.startsWith('lib/') || path === 'errors.ts';
}

// 'modules/items/items.service.ts' → 'items'; undefined outside modules/.
function moduleOf(path: string): string | undefined {
    return /^modules\/([^/]+)\//.exec(path)?.[1];
}

// Each cycle in `graph` as "a → b → a", found by walking every path once.
function findCycles(graph: Map<string, string[]>): string[] {
    const cycles: string[] = [];
    const finished = new Set<string>();
    const path: string[] = [];

    function visit(node: string) {
        if (path.includes(node)) {
            cycles.push([...path.slice(path.indexOf(node)), node].join(' → '));

            return;
        }

        if (finished.has(node))
            return;

        path.push(node);

        for (const next of graph.get(node) ?? [])
            visit(next);

        path.pop();
        finished.add(node);
    }

    for (const node of graph.keys())
        visit(node);

    return cycles;
}
