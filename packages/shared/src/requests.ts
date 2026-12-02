// Request bodies as Zod schemas, with their types inferred from them. index.ts re-exports the types only, so the browser
// never loads Zod. A schema may trim, lowercase or default a value, but never change its type.

import { z } from 'zod';

// Lowercased, as Postgres returns them, so ids compare cleanly in lists and sets.
export const uuid = z.guid({ error: 'Invalid id' }).toLowerCase();
