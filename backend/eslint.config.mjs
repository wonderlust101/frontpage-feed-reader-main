// Guard rails sit above today's highest values, so they flag new outliers without pushing needless extraction.

import { style, typescript } from '@frontpage/eslint-config';
import { defineConfig, globalIgnores } from 'eslint/config';

// Controllers hand req.body, req.query and req.params straight to a parse function (parseInput, parseCategoryId, …), so
// nothing reaches a service unchecked. RAW_REQUEST_INPUT is any other use of them.
const PARSE_CALL = 'CallExpression[callee.name=/^(parse|require)/]';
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
