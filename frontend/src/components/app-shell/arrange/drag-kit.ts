import type { ArrangeKit } from './arrange-kit';
import { ArrangeArea } from './arrange-area';
import { useDropRow, useFeedRow, useSortableRow, useZone } from './hooks/use-drag-rows';
import { SortableGroup } from './sortable-group';

// The real thing, for the signed-in shell to provide (ArrangeKitContext).
export const DRAG_KIT: ArrangeKit = { Area: ArrangeArea, Group: SortableGroup, useSortableRow, useFeedRow, useDropRow, useZone };
