// Three features, each beside a picture of the shipped part of the app that does it. The pictures are hidden from
// assistive tech and can't be reached (the heading and line carry the meaning); each wears one sticker naming it.

import type { ReactNode } from 'react';
import { FieldDot, NavRow } from '@/components/app-shell/nav-row';
import { Icon, type IconName } from '@/components/ui/icon';
import { READER_HOME } from '@/lib/routes';
import { SAMPLE_CATEGORY_ROWS } from '../_data/sample-front-page';
import { AddedCardPicture } from './added-card-picture';
import { SeenOnce } from './seen-once';

const STORY_TITLE = 'Why your stock tastes flat, and the one-hour fix';
const STORY_TEXT = 'Roast the bones first, keep it below a simmer, and salt at the very end. Nothing else on the page.';

export function Features() {
    return (
        <section className="landing-features" aria-labelledby="features-title">
            <h2 id="features-title" className="landing-section-title">
                Less Tab-Hopping. More Reading.
            </h2>
            <div className="landing-feature-rows">
                <Feature title="Sorted the Way You Think" line="Put feeds into color-coded categories and see what's new in each at a glance.">
                    <Picture tag={{ label: '7 unread', icon: 'empty-inbox', field: 'var(--color-field-sky)', tilt: -4 }}>
                        <SeenOnce className="landing-card landing-states">
                            <CategoryRows current="All Items" />
                            <CategoryRows current="Cooking" />
                        </SeenOnce>
                    </Picture>
                </Feature>
                <Feature title="Made for Actual Reading" line="Open any story in a calm reader and set it your way: text size, typeface, line height, contrast.">
                    <Picture>
                        <SeenOnce className="landing-reading">
                            <span className="landing-stepper landing-card">
                                <Tag label="Your size" icon="reading-face" field="var(--color-field-lilac)" tilt={-4} />
                                <span className="text-meta font-semibold text-ink-2">Text size</span>
                                {/* A text-size stepper, drawn without actions. */}
                                <span className="tool-button">
                                    <Icon name="text-smaller" />
                                </span>
                                <span className="landing-states w-12 text-center text-ui font-semibold">
                                    <span>100%</span>
                                    <span>125%</span>
                                </span>
                                <span className="tool-button">
                                    <Icon name="text-larger" />
                                </span>
                            </span>
                            <div className="landing-card landing-states landing-story">
                                <Story />
                                <Story isLarger />
                            </div>
                        </SeenOnce>
                    </Picture>
                </Feature>
                <Feature title="Just Type the Site" line="Paste a site's address and Frontpage finds its feed for you. No hunting for RSS links.">
                    <Picture tag={{ label: 'Found it', icon: 'mark-read', field: 'var(--color-field-leaf)', tilt: -3 }}>
                        <div className="landing-card landing-added">
                            <span className="landing-address">
                                <Icon name="website" />
                                slowkitchen.blog
                            </span>
                            <AddedCardPicture />
                        </div>
                    </Picture>
                </Feature>
            </div>
        </section>
    );
}

function Feature({ title, line, children }: { title: string; line: string; children: ReactNode }) {
    return (
        <div className="landing-feature">
            <div className="landing-feature-text">
                <h3 className="landing-feature-title">{title}</h3>
                <p className="text-body text-ink-2">{line}</p>
            </div>
            {children}
        </div>
    );
}

interface TagProps {
    label: string;
    icon: IconName;
    field: string;
    tilt: number;
}

function Picture({ tag, children }: { tag?: TagProps; children: ReactNode }) {
    return (
        <div className="landing-picture" aria-hidden="true" inert>
            {tag && <Tag {...tag} />}
            {children}
        </div>
    );
}

function Tag({ label, icon, field, tilt }: TagProps) {
    return (
        <span className="landing-tag" style={{ background: field, rotate: `${tilt}deg` }}>
            <Icon name={icon} size="inline" />
            {label}
        </span>
    );
}

// The sidebar's category list as shipped, with one row current. Not a size container: the rows keep their wide layout (the
// count beside the name), as the sidebar shows them, in a picture narrower than the sidebar. The column may shrink below
// the rows' content, so very large text shortens the names rather than widening the page.
function CategoryRows({ current }: { current: string }) {
    return (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-0.5 p-2.5">
            {SAMPLE_CATEGORY_ROWS.map((row) => (
                <li key={row.name}>
                    <NavRow
                        href={READER_HOME}
                        label={row.name}
                        lead={row.name === 'All Items' ? <Icon name="all-items" /> : <FieldDot color={row.field} />}
                        color={row.field}
                        isCurrent={row.name === current}
                        count={row.unread}
                    />
                </li>
            ))}
        </ul>
    );
}

// The reader's text at 100%, and at 125% in the same cell: the cell keeps the larger size's room below the text.
function Story({ isLarger = false }: { isLarger?: boolean }) {
    return (
        <div className={isLarger ? 'landing-story-larger' : ''}>
            <p className="landing-story-title">{STORY_TITLE}</p>
            <p className="landing-story-text">{STORY_TEXT}</p>
        </div>
    );
}
