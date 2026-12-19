/**
 * Timing rules for the homepage tour's automatic rotation. Kept free of the DOM so the
 * counting, pause and stop rules can be tested directly.
 */

export const TOUR_INTERVAL_MS = 8000;

export type TourGates = {
    inView: boolean;
    pageVisible: boolean;
    pointerOver: boolean;
    focusWithin: boolean;
};

export type TourRotation = {
    // Milliseconds counted toward the current tab.
    elapsed: number;
    // Last tick time while counting; null while suspended so time away is never counted.
    lastTime: number | null;
    paused: boolean;
    stopped: boolean;
};

export function createTourRotation(): TourRotation {
    return { elapsed: 0, lastTime: null, paused: false, stopped: false };
}

export function canCount(rotation: TourRotation, gates: TourGates): boolean {
    return (
        !rotation.stopped &&
        !rotation.paused &&
        gates.inView &&
        gates.pageVisible &&
        !gates.pointerOver &&
        !gates.focusWithin
    );
}

/** 0..1 for the selected tab's progress bar. */
export function tourProgress(rotation: TourRotation, interval = TOUR_INTERVAL_MS): number {
    if (rotation.stopped) {
        return 1;
    }
    return Math.min(1, Math.max(0, rotation.elapsed / interval));
}

export function suspendTour(rotation: TourRotation): TourRotation {
    return rotation.lastTime === null ? rotation : { ...rotation, lastTime: null };
}

export function pauseTour(rotation: TourRotation, paused: boolean): TourRotation {
    return rotation.paused === paused ? rotation : { ...rotation, paused, lastTime: null };
}

export function stopTour(rotation: TourRotation): TourRotation {
    return rotation.stopped ? rotation : { ...rotation, stopped: true, lastTime: null };
}

export type TourTick = {
    rotation: TourRotation;
    advance: boolean;
    counting: boolean;
};

export function tickTour(rotation: TourRotation, now: number, gates: TourGates, interval = TOUR_INTERVAL_MS): TourTick {
    if (!canCount(rotation, gates)) {
        return { rotation: suspendTour(rotation), advance: false, counting: false };
    }
    const delta = rotation.lastTime === null ? 0 : Math.max(0, now - rotation.lastTime);
    let elapsed = rotation.elapsed + delta;
    let advance = false;
    if (elapsed >= interval) {
        advance = true;
        elapsed %= interval;
    }
    return {
        rotation: { ...rotation, elapsed, lastTime: now },
        advance,
        counting: true,
    };
}
