// The one reader library the shell makes, for the screens inside it; each takes its actions with its own focus.

import { createContext, use } from 'react';
import type { LibraryFocus, ReaderLibrary, SharedLibrary } from '../_hooks/use-reader-library';

export const SharedLibraryContext = createContext<SharedLibrary | null>(null);

// The shell's library with focus landing on the calling screen's rows after a change.
export function useScreenLibrary(focus: LibraryFocus): ReaderLibrary {
    const library = use(SharedLibraryContext);

    if (!library)
        throw new Error('useScreenLibrary must be used inside the reader shell');

    return library.withFocus(focus);
}
