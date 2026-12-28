// Page 1's six moods as photo tiles, one photo for each category. A whole tile is one check box; the photos are decoration.

import type { DiscoverCategory } from '@frontpage/shared';
import { MOODS, type MoodId } from '@frontpage/shared/catalogue';
import { Icon } from '@/components/ui/icon';
import { PHOTO_SIZES, photoOf } from '../photos';
import { MoodSticker } from './mood-sticker';
import './mood-tiles.css';

// A row on a computer; the others load as they come near the screen.
const FIRST_TILES = 3;

interface MoodTilesProps {
    categories: DiscoverCategory[];
    picked: MoodId[];
    onToggle: (mood: MoodId) => void;
}

export function MoodTiles({ categories, picked, onToggle }: MoodTilesProps) {
    return (
        <ul className="mood-tiles">
            {MOODS.map((mood, index) => (
                <li key={mood.id}>
                    <label className="mood-tile" style={{ '--mood': `var(--color-field-${mood.color})` }}>
                        <input type="checkbox" className="mood-tile-box" checked={picked.includes(mood.id)} onChange={() => onToggle(mood.id)} />
                        <span aria-hidden="true" className="mood-photos">
                            {mood.categories.map((id) => {
                                const { position, ...file } = photoOf(id);

                                return (
                                    // eslint-disable-next-line @next/next/no-img-element -- two finished sizes; next/image would compress them again
                                    <img key={id} {...file} alt="" sizes={PHOTO_SIZES} loading={index < FIRST_TILES ? 'eager' : 'lazy'} className="mood-photo" style={{ objectPosition: position }} />
                                );
                            })}
                        </span>
                        <span className="mood-tile-mark">
                            <MoodSticker mood={mood.id} />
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
