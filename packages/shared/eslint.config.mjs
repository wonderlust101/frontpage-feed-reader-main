// index.ts may re-export ./requests as types only: a value export would load the Zod schemas, and Zod with them, in the
// browser. `export { type X } from` counts as a value export, since it still loads the file.

import { style, typescript } from '@frontpage/eslint-config';
import { defineConfig } from 'eslint/config';

const REQUESTS_VALUE_EXPORT = "ExportNamedDeclaration[source.value='./requests'][exportKind='value'], ExportAllDeclaration[source.value='./requests']";

export default defineConfig([
    ...typescript,
    ...style,
    {
        // Object shapes are interfaces (named in errors, faster to check); unions and derived types stay `type`.
        files: ['**/*.ts'],
        rules: { '@typescript-eslint/consistent-type-definitions': ['error', 'interface'] },
    },
    {
        files: ['src/index.ts'],
        rules: {
            'no-restricted-syntax': ['error', { selector: REQUESTS_VALUE_EXPORT, message: 'Re-export ./requests with "export type { … }" only, so the browser never loads Zod.' }],
        },
    },
]);
