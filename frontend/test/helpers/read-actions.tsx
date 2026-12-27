// Read actions for screens rendered without the shell, recording what they were asked to do.

import type { ScopeIds } from '../../src/features/items/items-query';
import type { ReadActions } from '../../src/app/(app)/_lib/shared-library';

export interface ReadActionsStub {
    actions: ReadActions;
    marks: { ids: string[]; isRead: boolean }[];
    markedAll: { scope: ScopeIds; name: string; marking?: number | null }[];
}

export function stubReadActions(): ReadActionsStub {
    const marks: ReadActionsStub['marks'] = [];
    const markedAll: ReadActionsStub['markedAll'] = [];

    return {
        marks,
        markedAll,
        actions: {
            setRead: async (items, isRead) => {
                marks.push({ ids: items.map((item) => item.id), isRead });

                return true;
            },
            markAllRead: async (scope, name, _refocus, marking) => {
                markedAll.push({ scope, name, marking });

                return true;
            },
        },
    };
}
