// Read actions for screens rendered without the shell, recording what they were asked to do.

import type { ItemScope } from '../../src/features/items/items-query';
import type { ReadActions } from '../../src/app/(app)/_lib/shared-library';

export interface ReadActionsStub {
    actions: ReadActions;
    marks: { ids: string[]; isRead: boolean }[];
    markedAll: { scope: ItemScope; name: string }[];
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
            markAllRead: async (scope, name) => {
                markedAll.push({ scope, name });

                return true;
            },
        },
    };
}
