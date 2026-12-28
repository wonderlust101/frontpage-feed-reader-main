// Add Feed tells the shell that it is open, for its tip. Not on a phone, where the line under its field says the same, nor
// with an address in it already, which `isEmpty` says as it opens.

import { useEffect, useEffectEvent } from 'react';
import { useTourStore } from '../_lib/tour-store';

export function useAddFeedTip(isEmpty: boolean) {
    const tour = useTourStore();
    const hasRoom = useEffectEvent(() => isEmpty && !matchMedia('(width < 40rem)').matches);

    useEffect(() => {
        tour.setState({ isAddingFeed: hasRoom() });

        return () => tour.setState({ isAddingFeed: false });
    }, [tour]);
}
