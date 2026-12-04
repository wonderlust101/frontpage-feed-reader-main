// Each field's hex value and contrast with ink, as the design system page labels its swatches. The colours themselves
// live in src/styles/tokens.css; keep these labels in step when one changes.

import type { FieldId } from '@/features/categories/fields';

interface Swatch { hex: { light: string; dark: string }; inkContrast: { light: string; dark: string } }

export const FIELD_SWATCHES: Record<FieldId, Swatch> = {
    lemon: { hex: { light: '#FFD000', dark: '#FFD000' }, inkContrast: { light: '13.5 : 1', dark: '13.5 : 1' } },
    coral: { hex: { light: '#FF756E', dark: '#FF756E' }, inkContrast: { light: '7.6 : 1', dark: '7.6 : 1' } },
    sky: { hex: { light: '#04ACFB', dark: '#04ACFB' }, inkContrast: { light: '7.8 : 1', dark: '7.8 : 1' } },
    leaf: { hex: { light: '#63DE44', dark: '#63DE44' }, inkContrast: { light: '11.4 : 1', dark: '11.4 : 1' } },
    lilac: { hex: { light: '#C085FE', dark: '#C085FE' }, inkContrast: { light: '7.6 : 1', dark: '7.6 : 1' } },
    tangerine: { hex: { light: '#FD9305', dark: '#FD9305' }, inkContrast: { light: '8.8 : 1', dark: '8.8 : 1' } },
    aqua: { hex: { light: '#0BDAC9', dark: '#0BDAC9' }, inkContrast: { light: '11.2 : 1', dark: '11.2 : 1' } },
    rose: { hex: { light: '#FE6AB9', dark: '#FE6AB9' }, inkContrast: { light: '7.5 : 1', dark: '7.5 : 1' } },
    none: { hex: { light: '#CBCBC3', dark: '#CBCBC3' }, inkContrast: { light: '12.1 : 1', dark: '12.1 : 1' } },
};
