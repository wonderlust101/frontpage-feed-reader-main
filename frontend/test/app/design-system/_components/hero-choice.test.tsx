// The design page's capsules color its hero by category, one at a time.

import { withDom } from '../../../helpers/dom';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test } from 'bun:test';
import { HeroCategorySwitch, HeroChoiceProvider } from '../../../../src/app/design-system/_components/hero-choice';

withDom();

test('pressing a category turns it on and the last one off', () => {
    render(<HeroChoiceProvider><HeroCategorySwitch /></HeroChoiceProvider>);

    const on = () => screen.getAllByRole('button', { pressed: true }).map((button) => button.textContent);

    expect(on()).toEqual(['All']);
    fireEvent.click(screen.getByRole('button', { name: 'Programming' }));
    expect(on()).toEqual(['Programming']);
});
