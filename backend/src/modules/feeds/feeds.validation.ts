/** The /api/fetch query. A missing or repeated `?url=` becomes undefined, which parseFeedUrl answers with `invalid_url`. */

import { z } from 'zod';

export const fetchQuery = z.object({ url: z.string().optional().catch(undefined) });
