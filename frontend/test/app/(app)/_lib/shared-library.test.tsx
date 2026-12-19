// useLayoutActions: list screens take the page layout change from the shell, and fail loudly outside one that provides it.

import { withDom } from '../../../helpers/dom';
import { renderHook } from '@testing-library/react';
import { describe, expect, test } from 'bun:test';
import type { ReactNode } from 'react';
import { LayoutActionsContext, useLayoutActions, type LayoutActions } from '../../../../src/app/(app)/_lib/shared-library';

withDom();

describe('useLayoutActions', () => {
    test('returns the actions the shell provides', () => {
        const actions: LayoutActions = { setPageLayout: async () => true };
        const wrapper = ({ children }: { children: ReactNode }) => <LayoutActionsContext value={actions}>{children}</LayoutActionsContext>;
        const { result } = renderHook(() => useLayoutActions(), { wrapper });

        expect(result.current).toBe(actions);
    });

    test('throws outside a provider', () => {
        expect(() => renderHook(() => useLayoutActions())).toThrow('useLayoutActions must be used inside');
    });
});
