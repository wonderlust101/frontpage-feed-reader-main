// Every preference saved in localStorage and mirrored onto <html> as a data attribute, defined once so the early
// script and the hooks can't drift apart. No attribute means the default, so the CSS needs no rule for it.

export interface SavedPreference {
    key: string;
    attribute: string;
    values: readonly string[];
}

export const SAVED_PREFERENCES = {
    theme: { key: 'frontpage-theme', attribute: 'theme', values: ['light', 'dark'] },
    contrast: { key: 'frontpage-contrast', attribute: 'contrast', values: ['standard', 'more'] },
    textSize: { key: 'frontpage-text-size', attribute: 'textSize', values: ['90', '125', '150', '200'] },
    leading: { key: 'frontpage-leading', attribute: 'leading', values: ['tight', 'loose'] },
    measure: { key: 'frontpage-measure', attribute: 'measure', values: ['narrow', 'wide'] },
    density: { key: 'frontpage-density', attribute: 'density', values: ['compact', 'spacious'] },
    readingFace: { key: 'frontpage-reading-face', attribute: 'readingFace', values: ['atkinson', 'lexend'] },
    motion: { key: 'frontpage-motion', attribute: 'motion', values: ['reduce'] },
    sidebar: { key: 'frontpage-sidebar', attribute: 'sidebar', values: ['collapsed'] },
} as const satisfies Record<string, SavedPreference>;

export const SAVED_PREFERENCES_SCRIPT = savedPreferencesScript(Object.values(SAVED_PREFERENCES));

// The script copies each saved choice onto <html> before the first paint, and again whenever another tab changes one of
// them; it drops unknown values and ignores blocked storage. Wrapped in a function so it leaves no globals behind.
export function savedPreferencesScript(preferences: readonly SavedPreference[]): string {
    const keys = JSON.stringify(preferences.map(({ key }) => key));
    const copies = preferences
        .map(
            ({ key, attribute, values }) =>
                `v=localStorage.getItem(${JSON.stringify(key)});if(${JSON.stringify(values)}.indexOf(v)>-1)d.dataset.${attribute}=v;else delete d.dataset.${attribute};`,
        )
        .join('');

    // Another key's event is skipped: re-copying then would drop a choice this tab holds only in memory (storage full).
    return `(function(){var d=document.documentElement;function a(e){if(e&&e.key!==null&&${keys}.indexOf(e.key)<0)return;try{var v;${copies}}catch(x){}}a();addEventListener('storage',a)})();`;
}
