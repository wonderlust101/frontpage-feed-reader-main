// Page 1's six moods as photo tiles, one photo for each category. A whole tile is one check box; the photos are decoration.

import { MOODS, type MoodId } from '@frontpage/shared/catalogue';
import { Icon } from '@/components/ui/icon';
import { useImageFailure } from '../hooks/use-image-failure';
import { PHOTO_SIZES, photoOf, type CategoryId } from '../photos';
import { MoodSticker } from './mood-sticker';
import type { WelcomeCategory } from '../welcome-discover';
import './mood-tiles.css';

// A row on a computer; the others load as they come near the screen.
const FIRST_TILES = 3;

interface MoodTilesProps {
    categories: WelcomeCategory[];
    picked: MoodId[];
    onToggle: (mood: MoodId) => void;
}

export function MoodTiles({ categories, picked, onToggle }: MoodTilesProps) {
    return (
        // The role is spelled out: Safari drops it from a list without bullets.
        <ul role="list" className="mood-tiles">
            {MOODS.map((mood, index) => (
                <li key={mood.id}>
                    <label className="mood-tile" style={{ '--mood': `var(--color-field-${mood.color})` }}>
                        <input type="checkbox" className="mood-tile-box" checked={picked.includes(mood.id)} onChange={() => onToggle(mood.id)} />
                        <MoodPhotos categories={mood.categories} loading={index < FIRST_TILES ? 'eager' : 'lazy'} />
                        <span className="mood-tile-mark">
                            <MoodSticker mood={mood.id} flies={picked.includes(mood.id)} />
                            <span aria-hidden="true" className="mood-tile-check">
                                <Icon name="mark-read" size="inline" />
                            </span>
                        </span>
                        <span className="mood-tile-words">
                            <strong className="mood-tile-name">{mood.name}</strong>
                            <span className="mood-tile-topics">
                                {categories
                                    .filter((category) => category.mood === mood.id)
                                    .map((category) => category.name)
                                    .join(', ')}
                            </span>
                        </span>
                    </label>
                </li>
            ))}
        </ul>
    );
}

// One for each category; decoration, on their mood's color (--mood).
export function MoodPhotos({ categories, loading }: { categories: readonly CategoryId[]; loading: 'eager' | 'lazy' }) {
    return (
        <span aria-hidden="true" className="mood-photos">
            {categories.map((id) => <TilePhoto key={id} category={id} loading={loading} />)}
        </span>
    );
}

// Its mood's color shows until it is there, and stays when it never comes.
function TilePhoto({ category, loading }: { category: CategoryId; loading: 'eager' | 'lazy' }) {
    const { hasFailed, ...watch } = useImageFailure();
    const { position, ...file } = photoOf(category);

    if (hasFailed)
        return <span className="mood-photo" />;

    // eslint-disable-next-line @next/next/no-img-element -- two finished sizes; next/image would compress them again
    return <img {...watch} {...file} alt="" sizes={PHOTO_SIZES} loading={loading} className="mood-photo" style={{ objectPosition: position }} />;
}
