// The mood tiles: each a check box with its mood's name, under photos that are only decoration.

import { withDom } from '../../../helpers/dom';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, mock, test } from 'bun:test';
import { MOODS } from '@frontpage/shared/catalogue';
import { MoodTiles } from '../../../../src/features/welcome/components/mood-tiles';
import { smallDiscover } from '../../../helpers/small-discover';
import { withImagesOnTheirWay } from '../../../helpers/images';

withDom();
withImagesOnTheirWay();

const TODAY = smallDiscover();

const photosOf = (box: HTMLElement) => [...box.closest('label')!.querySelectorAll('img')];

describe('MoodTiles', () => {
    test('every mood is a check box with its name and its categories, checked when it is picked', () => {
        render(<MoodTiles categories={TODAY.categories} picked={['teach-me']} onToggle={() => {}} />);

        const boxes = screen.getAllByRole<HTMLInputElement>('checkbox');

        expect(boxes).toHaveLength(6);
        MOODS.forEach((mood, index) => expect(boxes[index]!.closest('label')!.textContent).toContain(mood.name));
        expect(within(boxes[1]!.closest('label')!).getByText('Science, Culture')).toBeTruthy();
        expect(boxes.map((box) => box.checked)).toEqual([false, true, false, false, false, false]);
    });

    test('pressing one says which mood', () => {
        const onToggle = mock(() => {});

        render(<MoodTiles categories={TODAY.categories} picked={[]} onToggle={onToggle} />);
        fireEvent.click(screen.getByRole('checkbox', { name: /Catch Me Up/ }));

        expect(onToggle.mock.calls).toEqual([['catch-me-up']] as never);
    });

    test('one photo for each category, never read out, in a small and a whole copy', () => {
        render(<MoodTiles categories={TODAY.categories} picked={[]} onToggle={() => {}} />);

        const photos = photosOf(screen.getByRole('checkbox', { name: /Teach Me Something/ }));

        expect(photos).toHaveLength(2);
        expect(photos[0]!.closest('[aria-hidden="true"]')).toBeTruthy();
        expect(screen.queryAllByRole('img')).toEqual([]);
        expect(photos[0]!.getAttribute('srcset')).toBe('/welcome/small/science.webp 480w, /welcome/science.webp 960w');
        // The Great Wave's file is 600 px wide.
        expect(photos[1]!.getAttribute('srcset')).toBe('/welcome/small/culture.webp 480w, /welcome/culture.webp 600w');
    });

    test('only the first tiles load at once', () => {
        render(<MoodTiles categories={TODAY.categories} picked={[]} onToggle={() => {}} />);

        const loading = screen.getAllByRole('checkbox').map((box) => photosOf(box).map((photo) => photo.getAttribute('loading')));

        expect(loading.slice(0, 3).flat().every((value) => value === 'eager')).toBe(true);
        expect(loading.slice(3).flat().every((value) => value === 'lazy')).toBe(true);
    });

    test("a photo that fails gives way to its mood's color", () => {
        render(<MoodTiles categories={TODAY.categories} picked={[]} onToggle={() => {}} />);

        const tile = screen.getByRole('checkbox', { name: /Feed Me/ }).closest('label')!;

        fireEvent.error(photosOf(tile)[0]!);

        expect(photosOf(tile)).toHaveLength(1);
        // Its place stays, in the color the tile gives it.
        expect(tile.querySelectorAll('.mood-photo')).toHaveLength(2);
        expect(tile.style.getPropertyValue('--mood')).toBe('var(--color-field-coral)');
    });
});
