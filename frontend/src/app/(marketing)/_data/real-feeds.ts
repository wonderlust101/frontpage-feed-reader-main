// How many real feeds wait behind Try It Now: counted, so the page is right when the catalogue changes. Only for components
// drawn on the server, or the catalogue comes along as script.

import { CATALOGUE } from '@frontpage/shared/catalogue';

export const REAL_FEEDS = CATALOGUE.reduce((total, category) => total + category.feeds.length, 0);
