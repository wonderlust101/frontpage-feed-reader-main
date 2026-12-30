// The no-restricted-imports blocks and import/no-restricted-paths zones enforce the folder rules in AGENTS.md: shared code
// never reaches into features or routes, and a feature never imports another.

import { readdirSync } from 'node:fs';
import { style } from '@frontpage/eslint-config';
import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const NO_FEATURES = { group: ['@/features/*'], message: 'Shared code is feature-agnostic: pass plain data in instead.' };

const NO_APP = { group: ['@/app/*'], message: 'Only routes live in app/; move shared code out of it.' };

const NO_APP_SHELL = { group: ['@/components/app-shell/*'], message: 'components/ui primitives import nothing app-specific.' };

const NO_COMPONENTS = { group: ['@/components/*'], message: 'lib/ holds framework-light helpers, not UI.' };

const NO_FEEDBACK = { group: ['@/components/feedback/*'], message: 'components/ui primitives import nothing app-specific.' };

// One zone per feature folder, read from disk so a new feature is covered without editing this file.
const FEATURE_ZONES = readdirSync(new URL('./src/features', import.meta.url), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => ({
        target: `./src/features/${name}`,
        from: './src/features',
        except: [`./${name}`],
        message: 'A feature never imports another feature: move what both need to components/ or lib/.',
    }));

// The design system page shows shared code only; another route's private folders are that route's.
const DESIGN_SYSTEM_ZONE = {
    target: './src/app/design-system',
    from: ['./src/app/(app)', './src/app/(auth)'],
    message: 'Show shared components here; move what a demo needs out of the route that owns it.',
};

// The request schemas carry Zod: the frontend takes only their types, from @frontpage/shared. A separate rule, because
// the folder blocks' no-restricted-imports options replace each other rather than merge.
const SHARED_REQUESTS = "[source.value='@frontpage/shared/requests']";
const NO_SHARED_REQUESTS = `ImportDeclaration${SHARED_REQUESTS}, ImportExpression${SHARED_REQUESTS}, ExportNamedDeclaration${SHARED_REQUESTS}, ExportAllDeclaration${SHARED_REQUESTS}`;

// Zustand's create() makes a module-level store, which the server would share across requests: stores come from
// createStore inside a provider (lib/store-context.tsx).
const NO_GLOBAL_STORE = [
    "ImportDeclaration[source.value='zustand'] > ImportSpecifier[imported.name='create']",
    'ImportDeclaration[source.value=/^zustand/] > ImportNamespaceSpecifier',
    "ImportDeclaration[source.value='zustand/traditional']",
    // createStore called (directly or curried) as a module-level variable's value.
    ':matches(Program > VariableDeclaration, Program > ExportNamedDeclaration > VariableDeclaration) > VariableDeclarator > CallExpression:matches([callee.name=\'createStore\'], [callee.callee.name=\'createStore\'])',
].join(', ');

// The signed-in reader's query options. Shared list and reader code reads through useLibrarySource() so another visitor's
// library can stand in; only the reader's own files (allow-listed below) name these modules.
const READER_QUERY_MODULES = ['items/items-query', 'categories/categories-query', 'subscriptions/subscriptions-query', 'preferences/preferences-query'].map((path) => ({
    name: `@/features/${path}`,
    allowTypeImports: true,
    message: 'Read data through useLibrarySource().',
}));

const READER_ONLY_FILES = ['reader-shell', 'reader-list-page', 'added-feed'].map((name) => `src/app/(app)/_components/${name}.tsx`).concat(['use-new-articles', 'use-reader-library', 'use-retry-feed', 'use-set-page-layout'].map((name) => `src/app/(app)/_hooks/${name}.ts`));

const eslintConfig = defineConfig([
    ...nextVitals,
    ...nextTs,
    ...style,
    {
        files: ['src/components/**'],
        rules: { 'no-restricted-imports': ['error', { patterns: [NO_FEATURES, NO_APP] }] },
    },
    {
        files: ['src/components/ui/**'],
        rules: { 'no-restricted-imports': ['error', { patterns: [NO_FEATURES, NO_APP, NO_APP_SHELL, NO_FEEDBACK] }] },
    },
    {
        files: ['src/features/**'],
        rules: { 'no-restricted-imports': ['error', { patterns: [NO_APP] }] },
    },
    {
        files: ['src/lib/**'],
        rules: { 'no-restricted-imports': ['error', { patterns: [NO_FEATURES, NO_APP, NO_COMPONENTS] }] },
    },
    {
        files: ['src/app/(app)/_components/**', 'src/app/(app)/_hooks/**'],
        ignores: READER_ONLY_FILES,
        rules: { 'no-restricted-imports': ['error', { paths: READER_QUERY_MODULES }] },
    },
    {
        // Object shapes are interfaces, as in backend and packages/shared; type stays for unions, functions and derived types.
        rules: { '@typescript-eslint/consistent-type-definitions': ['error', 'interface'] },
    },
    {
        // What the React Compiler can't take on yet, it leaves out without a word: the component then redraws all of itself.
        files: ['src/**'],
        rules: { 'react-hooks/todo': 'error', 'react-hooks/invariant': 'error' },
    },
    {
        rules: { 'import/no-restricted-paths': ['error', { basePath: import.meta.dirname, zones: [...FEATURE_ZONES, DESIGN_SYSTEM_ZONE] }] },
    },
    {
        rules: {
            'no-restricted-syntax': [
                'error',
                { selector: NO_SHARED_REQUESTS, message: 'Import request types from @frontpage/shared; the schemas in /requests would load Zod in the browser.' },
                { selector: NO_GLOBAL_STORE, message: 'Make stores with createStore inside a provider (lib/store-context.tsx): a module-level store is shared by every request on the server.' },
            ],
        },
    },
    globalIgnores(['.next/**', 'out/**', 'build/**', 'next-env.d.ts']),
]);

export default eslintConfig;
