// Category colors a guest has chosen, kept in localStorage. Changes reach every user of the hook and other open tabs,
// and set the CSS properties on <html> that the shell paints from.

import 'client-only';
import { useMemo, useSyncExternalStore } from 'react';
import { applyCategoryFields, CATEGORY_FIELDS_KEY } from '../category-field-vars';
import { assignFields, categoryFieldById, type Field, type FieldChoices, type FieldId } from '../fields';

const NO_CHOICES: FieldChoices = {};

const listeners = new Set<() => void>();

let memoryRaw: string | null = null;

let cached: { raw: string | null; choices: FieldChoices } = { raw: null, choices: NO_CHOICES };

// False once a save fails (a full quota): storage then holds an older value, so memory is the truth until a save works.
let storageWritable = true;

// `presets` are fields categories start with before the reader chooses; without one a category has "No color".
export function useCategoryFields<Id extends string>(
    categoryIds: readonly Id[],
    presets?: FieldChoices,
): [Record<Id, Field>, (id: Id, fieldId: FieldId) => void] {
    const choices = useSyncExternalStore(subscribe, readChoices, () => NO_CHOICES);

    // Callers often pass a new array on every render; a joined key keeps the memo stable while the ids are the same.
    const idsKey = categoryIds.join('\n');
    // The key is the same ids, joined, so splitting it gives them back.
    const fields = useMemo(() => assignFields(idsKey.split('\n') as Id[], choices, presets), [idsKey, choices, presets]);

    return [fields, storeChoice];
}

function subscribe(listener: () => void) {
    listeners.add(listener);

    function onStorage(event: StorageEvent) {
        if (event.key !== CATEGORY_FIELDS_KEY)
            return;

        applyCategoryFields(readChoices());
        listener();
    }

    window.addEventListener('storage', onStorage);

    return () => {
        listeners.delete(listener);
        window.removeEventListener('storage', onStorage);
    };
}

// Returns the same object until it changes, as useSyncExternalStore requires.
function readChoices(): FieldChoices {
    let raw = memoryRaw;

    try {
        if (storageWritable)
            raw = localStorage.getItem(CATEGORY_FIELDS_KEY);
    } catch {
        // Blocked storage: this visit's in-memory copy stands in.
    }

    if (raw !== cached.raw)
        cached = { raw, choices: parseChoices(raw) };

    return cached.choices;
}

function parseChoices(raw: string | null): FieldChoices {
    try {
        const parsed: unknown = raw ? JSON.parse(raw) : {};

        if (!parsed || typeof parsed !== 'object')
            return NO_CHOICES;

        return Object.fromEntries(
            Object.entries(parsed).filter((entry): entry is [string, FieldId] => typeof entry[1] === 'string' && categoryFieldById(entry[1]) !== undefined),
        );
    } catch {
        return NO_CHOICES;
    }
}

function storeChoice(id: string, fieldId: FieldId) {
    memoryRaw = JSON.stringify({ ...readChoices(), [id]: fieldId });

    try {
        localStorage.setItem(CATEGORY_FIELDS_KEY, memoryRaw);
        storageWritable = true;
    } catch {
        // Storage can be unavailable in private windows or full; the in-memory copy still holds for this visit.
        storageWritable = false;
    }

    applyCategoryFields({ [id]: fieldId });
    listeners.forEach((listener) => listener());
}
