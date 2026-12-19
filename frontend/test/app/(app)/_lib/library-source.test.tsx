// useLibrarySource: screens read the shell's library source, and fail loudly outside a shell that provides one.

import { withDom } from '../../../helpers/dom';
import { renderHook } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import type { ReactNode } from 'react';
import { LibrarySourceContext, useLibrarySource } from '../../../../src/app/(app)/_lib/library-source';
import { READER_SOURCE } from '../../../../src/app/(app)/_lib/reader-source';

withDom();

describe('useLibrarySource', () => {
    test('returns the source the shell provides', () => {
        const wrapper = ({ children }: { children: ReactNode }) => <LibrarySourceContext value={READER_SOURCE}>{children}</LibrarySourceContext>;
        const { result } = renderHook(() => useLibrarySource(), { wrapper });

        expect(result.current).toBe(READER_SOURCE);
    });

    test('throws outside a provider', () => {
        expect(() => renderHook(() => useLibrarySource())).toThrow('useLibrarySource must be used inside');
    });
});
