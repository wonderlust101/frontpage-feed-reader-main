// The reader's categories for the pages inside the shell (a category page's heading), so a rename shows there at once.

import { createContext } from 'react';
import type { ReaderCategory } from './reader-categories';

export const CategoriesContext = createContext<ReaderCategory[]>([]);
