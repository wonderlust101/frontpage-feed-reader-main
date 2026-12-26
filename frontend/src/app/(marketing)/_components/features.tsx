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
                Make Yourself at Home.
            </h2>
            <div className="landing-feature-rows">
                <Feature title="Every Feed in Its Place" line="Sort your feeds into color-coded categories, like Cooking or Football, and the number next to each one tells you how much is new. Recipes and match reports never have to share a shelf.">
                    <Picture tag={{ label: '7 unread', icon: 'empty-inbox', field: 'var(--color-field-sky)', tilt: -4 }}>
                        <SeenOnce className="landing-card landing-states">
                            <CategoryRows current="All Items" />
                            <CategoryRows current="Cooking" />
                        </SeenOnce>
                    </Picture>
                </Feature>
                <Feature title="Get Comfy and Read" line="Open any story in a calm, clean reader, then fuss with it until it feels like your favorite book. You can change the text size, typeface, line spacing and line length.">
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
                <Feature title="Just Toss Us a Link" line="Paste a site’s address and we’ll fetch its feed, which is the list of new stories the site publishes. You’ll never have to hunt for an RSS link yourself. Newsletters work too, as long as they have a feed.">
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
