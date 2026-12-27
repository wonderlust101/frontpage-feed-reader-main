// How something that comes in during a scene is drawn (landing.css): out of sight before its step, coming in from it on,
// and as it always is in the still picture.

export type Arrival = 'waiting' | 'arriving' | undefined;

export function arrivalAt(step: number | null, from: number): Arrival {
    if (step === null)
        return undefined;

    return step < from ? 'waiting' : 'arriving';
}
