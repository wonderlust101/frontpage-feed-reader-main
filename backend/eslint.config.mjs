// Guard rails sit above today's highest values, so they flag new outliers without pushing needless extraction.

import { style, typescript } from '@frontpage/eslint-config';
import { defineConfig, globalIgnores } from 'eslint/config';
import jsdoc from 'eslint-plugin-jsdoc';

// Controllers hand req.body, req.query and req.params straight to a parse function (parseInput, parseCategoryId, …), so
// nothing reaches a service unchecked. RAW_REQUEST_INPUT is any other use of them.
const PARSE_CALL = 'CallExpression[callee.name=/^(parse|require)/]';
// TSDoc on every function: function declarations, classes and their constructors, and top-level arrow functions.
const DOCUMENTED = {
    publicOnly: false,
    require: { FunctionDeclaration: true, ClassDeclaration: true, MethodDefinition: true },
    contexts: ['Program > VariableDeclaration > VariableDeclarator > ArrowFunctionExpression', 'ExportNamedDeclaration > VariableDeclaration > VariableDeclarator > ArrowFunctionExpression'],
};

const RAW_REQUEST_INPUT = `MemberExpression[object.name='req'][property.name=/^(body|query|params)$/]:not(${PARSE_CALL} > .arguments, ${PARSE_CALL} > MemberExpression.arguments > .object)`;

export default defineConfig([
    globalIgnores(['drizzle/**', 'node_modules/**']),
    ...typescript,
    ...style,
    {
        // Object shapes are interfaces (named in errors, faster to check); unions and derived types stay `type`.
        files: ['**/*.ts'],
        rules: { '@typescript-eslint/consistent-type-definitions': ['error', 'interface'] },
    },
    {
        files: ['src/**/*.ts'],
        rules: {
            complexity: ['warn', 20],
            'max-depth': ['warn', 3],
            'max-params': ['warn', 5],
            'max-lines': ['warn', { max: 400, skipBlankLines: true, skipComments: true }],
            // What a module promises its callers is written down, so a change inside can't silently change it.
            '@typescript-eslint/explicit-module-boundary-types': 'error',
        },
    },
    {
        // Logs go through config/logger.ts (one JSON line on stdout, errors described); scripts print CLI output.
        files: ['src/**/*.ts'],
        ignores: ['src/scripts/**'],
        rules: { 'no-console': 'error' },
    },
    {
        files: ['src/**/*.ts', 'test/helpers/**/*.ts'],
        ...jsdoc.configs['flat/recommended-typescript-error'],
        rules: {
            ...jsdoc.configs['flat/recommended-typescript-error'].rules,
            'jsdoc/require-jsdoc': ['error', DOCUMENTED],
            // A destructured parameter is documented under one name (e.g. `@param closers`), not property by property.
            'jsdoc/require-param': ['error', { checkDestructured: false }],
            'jsdoc/check-param-names': ['error', { checkDestructured: false }],
            'jsdoc/require-returns': ['error', { forceReturnsWithAsync: false }],
            'jsdoc/require-throws': 'error',
            'jsdoc/check-tag-names': ['error', { typed: true, definedTags: ['remarks'] }],
            // One blank line between the description and the tags, none between tags.
            'jsdoc/tag-lines': ['error', 'never', { startLines: 1 }],
        },
    },
    {
        files: ['src/modules/**/*.controller.ts'],
        rules: {
            'no-restricted-syntax': [
                'error',
                { selector: RAW_REQUEST_INPUT, message: 'Pass req.body, req.query or req.params straight to a parse function (parseInput, parseCategoryId, …).' },
                { selector: "VariableDeclarator[init.name='req'] > ObjectPattern", message: 'Don\'t destructure req: pass req.body, req.query or req.params to a parse function.' },
                { selector: "TSTypeReference[typeName.name='Request']", message: 'Type the request as ApiRequest (types/api-request.ts): its body and query stay unknown until parsed.' },
                { selector: "TSTypeReference[typeName.name='Response']:not([typeArguments])", message: 'Give Response its body type (Response<CategoryResponse>, or Response<void> for none), so res.json is checked.' },
            ],
        },
    },
]);
