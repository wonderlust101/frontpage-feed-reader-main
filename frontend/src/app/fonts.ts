// The app's typefaces, shared by the root layout and the global error page (which replaces it and must bring its own).

import { Atkinson_Hyperlegible_Next, Bricolage_Grotesque, JetBrains_Mono, Lexend, Onest } from 'next/font/google';

const bricolage = Bricolage_Grotesque({
    variable: '--font-bricolage',
    subsets: ['latin'],
    axes: ['opsz'],
});

// Not preloaded: only code and data use it, and few pages show those.
const jetbrainsMono = JetBrains_Mono({
    variable: '--font-jetbrains-mono',
    subsets: ['latin'],
    preload: false,
});

const onest = Onest({
    variable: '--font-onest',
    subsets: ['latin'],
});

// Not preloaded: they download only when a reader picks them.
const atkinson = Atkinson_Hyperlegible_Next({
    variable: '--font-atkinson',
    subsets: ['latin'],
    preload: false,
    // Next has no measures for it: its stand-in is ours (tokens.css).
    adjustFontFallback: false,
    fallback: ['Atkinson Fallback'],
});

const lexend = Lexend({
    variable: '--font-lexend',
    subsets: ['latin'],
    preload: false,
});

export const FONT_VARIABLES = [bricolage, onest, jetbrainsMono, atkinson, lexend].map((font) => font.variable).join(' ');
