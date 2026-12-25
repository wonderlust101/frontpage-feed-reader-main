// Whether the unread counts couldn't be read (a guest's: a reader's come with their lists), and reading them again.

import { createContext } from 'react';

export interface UnreadCount { isLost: boolean; countAgain: () => Promise<void> }

export const UnreadCountContext = createContext<UnreadCount>({ isLost: false, countAgain: async () => {} });
