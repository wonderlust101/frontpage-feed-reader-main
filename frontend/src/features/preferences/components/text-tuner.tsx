// The Text tuner (Reading page and reader): four tabs across from 20em of its own width, else a list that opens in place.
// The one open panel sits in the DOM where its layout reads it, so Tab order is the order on screen.

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { Icon } from '@/components/ui/icon';
import { READING_SETTINGS } from '../reader-preferences';
import { choiceLabel, TEXT_SETTINGS, type ReadingValues, type TextSetting, type TextValues } from '../reading-settings';
import { Segments } from './segments';
import { SizeLadder } from './size-ladder';
import { TypefaceRows } from './typeface-rows';

interface TextTunerProps {
    open: TextSetting;
    onOpenChange: (open: TextSetting) => void;
    // 'fit': tabs or a list by the tuner's own width. 'open-first': always the list, the open setting on top (a short
    // sheet, or 200% text), so its choices show first.
    layout: 'fit' | 'open-first';
    values: TextValues;
    onChange: <Setting extends TextSetting>(setting: Setting, value: ReadingValues[Setting]) => void;
}

// Tabs need about 20em: four short names over their values.
const TABS_MIN_EM = 20;

export function TextTuner({ open, onOpenChange, layout, values, onChange }: TextTunerProps) {
    const tunerRef = useRef<HTMLDivElement>(null);
    const panelId = useId();
    // The server and the first render use the list's DOM order; CSS already draws the tabs where they fit, so nothing moves
    // when the measurement arrives and React moves the panel after the fourth tab.
    const [isWide, setIsWide] = useState(false);

    useEffect(() => {
        const tuner = tunerRef.current;

        if (!tuner)
            return;

        // Moving the panel moves the focused choice inside it, which blurs it; focus goes straight back, without a scroll.
        const observer = new ResizeObserver(() => {
            const focused = document.activeElement;
            const isFocusInPanel = focused instanceof HTMLElement && focused.closest('.text-tuner-panel') !== null && tuner.contains(focused);

            flushSync(() => setIsWide(tuner.getBoundingClientRect().width / parseFloat(getComputedStyle(tuner).fontSize) >= TABS_MIN_EM));

            if (isFocusInPanel && document.activeElement !== focused)
                focused.focus({ preventScroll: true });
        });

        observer.observe(tuner);

        return () => observer.disconnect();
    }, []);

    const isTabs = layout === 'fit' && isWide;
    const order = layout === 'open-first' ? [open, ...TEXT_SETTINGS.filter((setting) => setting !== open)] : TEXT_SETTINGS;
    const panel = (
        <div key="panel" id={panelId} className="text-tuner-panel">
            <p aria-hidden="true" className="text-tuner-heading">
                {READING_SETTINGS[open].fullName}
            </p>
            {choicesFor(open, values, onChange)}
        </div>
    );

    // One list, the panel keyed in it, so moving between layouts moves the panel rather than remounting it (and its focus).
    const tabs = order.flatMap((setting) => {
        const isOpen = setting === open;
        const label = choiceLabel(setting, values[setting]);
        const tab = (
            <button
                key={setting}
                type="button"
                aria-expanded={isOpen}
                aria-controls={isOpen ? panelId : undefined}
                onClick={() => onOpenChange(setting)}
                className="text-tuner-tab"
            >
                <span className="text-tuner-name">
                    <span className="text-tuner-short">{READING_SETTINGS[setting].name}</span>
                    <span className="text-tuner-full">{READING_SETTINGS[setting].fullName}</span>
                </span>
                <span className="text-tuner-value">
                    {/* A tab is a quarter of the tuner: "Atkinson" fits it where "Atkinson Hyperlegible" can't. Both are in the */}
                    {/* page and CSS picks one by the tuner's width, so nothing changes when the measurement arrives. */}
                    {label.includes(' ') ? (
                        <>
                            <span className="text-tuner-long">{label}</span>
                            <span className="text-tuner-tabbed">{label.split(' ')[0]}</span>
                        </>
                    ) : (
                        label
                    )}
                    <Icon name="expand" size="inline" className="text-tuner-chevron" />
                </span>
            </button>
        );

        return isOpen && !isTabs ? [tab, panel] : [tab];
    });

    return (
        <div ref={tunerRef} data-layout={layout} data-open={open} className="text-tuner">
            <div className="text-tuner-grid">{isTabs ? [...tabs, panel] : tabs}</div>
        </div>
    );
}

function choicesFor(setting: TextSetting, values: TextValues, onChange: TextTunerProps['onChange']): ReactNode {
    switch (setting) {
        case 'size':
            return <SizeLadder value={values.size} onChange={(value) => onChange('size', value)} />;
        case 'face':
            return <TypefaceRows value={values.face} onChange={(value) => onChange('face', value)} />;
        default:
            return <Segments setting={setting} value={values[setting]} onChange={(value) => onChange(setting, value)} />;
    }
}
