// All eight reading settings at once, for the screens that show or reset them together.

import 'client-only';
import { READING_SETTING_KEYS, type ReadingValues } from '../reading-settings';
import type { ReadingSettingKey } from '../reader-preferences';
import { useContrast, useDensity, useLeading, useMeasure, useMotion, useReadingFace, useTextSize, useTheme } from './use-reader-preferences';

export interface ReadingSettings {
    values: ReadingValues;
    set: <Key extends ReadingSettingKey>(key: Key, value: ReadingValues[Key]) => void;
    setAll: (values: ReadingValues) => void;
}

type Setters = { [Key in ReadingSettingKey]: (value: ReadingValues[Key]) => void };

export function useReadingSettings(): ReadingSettings {
    const [size, setSize] = useTextSize();
    const [face, setFace] = useReadingFace();
    const [spacing, setSpacing] = useLeading();
    const [length, setLength] = useMeasure();
    const [theme, setTheme] = useTheme();
    const [contrast, setContrast] = useContrast();
    const [motion, setMotion] = useMotion();
    const [room, setRoom] = useDensity();
    const values: ReadingValues = { size, face, spacing, length, theme, contrast, motion, room };
    const setters: Setters = {
        size: setSize,
        face: setFace,
        spacing: setSpacing,
        length: setLength,
        theme: setTheme,
        contrast: setContrast,
        motion: setMotion,
        room: setRoom,
    };

    function set<Key extends ReadingSettingKey>(key: Key, value: ReadingValues[Key]) {
        setters[key](value);
    }

    function setOne<Key extends ReadingSettingKey>(key: Key, next: ReadingValues) {
        set(key, next[key]);
    }

    function setAll(next: ReadingValues) {
        for (const key of READING_SETTING_KEYS)
            setOne(key, next);
    }

    return { values, set, setAll };
}
