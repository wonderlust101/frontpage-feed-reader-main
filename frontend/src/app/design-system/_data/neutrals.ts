// The neutral and status tokens as documented on the design system page. The values live in src/styles/tokens.css;
// these hex strings only label the swatches, so keep them in step when a token changes.

export const NEUTRALS = [
    { token: 'ground', light: '#EFEFEF', dark: '#121212', job: 'Page ground, dialogs and the reading column' },
    { token: 'ground-2', light: '#E7E7E7', dark: '#262626', job: 'Panels: AI summaries, code, row hover' },
    { token: 'ink', light: '#0A0A0A', dark: '#F2F2F2', job: 'Everything a reader must read' },
    { token: 'ink-2', light: '#333333', dark: '#D0D0D0', job: 'Intros and supporting text; ink in high contrast' },
    { token: 'meta', light: '#575757', dark: '#A2A2A2', job: 'Times, counts and source names only; darker in high contrast' },
    { token: 'panel', light: '#EFEFEF', dark: '#121212', job: 'The app shell’s header, category panel and drawer' },
    { token: 'workspace', light: '#FAFAFA', dark: '#1B1B1B', job: 'The app shell’s workspace, its toolbar and its menus' },
    { token: 'rule-soft', light: '#E2E2E2', dark: '#2E2E2E', job: 'Row rules between items; ink in high contrast' },
    { token: 'slab', light: '#0A0A0A', dark: '#656565', job: 'The hard offset shadow under what can be pressed or floats' },
    { token: 'warning', light: '#8A5300', dark: '#F2B13B', job: 'Stale feeds and cautions, always with a label' },
    { token: 'error', light: '#C8001E', dark: '#FF4D5E', job: 'Failing feeds and form errors, always with the diamond' },
    { token: 'destructive', light: '#C8001E', dark: '#C8001E', job: 'A destructive dialog’s confirm: the one red fill' },
];
