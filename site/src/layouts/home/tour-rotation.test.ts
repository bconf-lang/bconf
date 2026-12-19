import { describe, expect, it } from "vitest";
import {
    TOUR_INTERVAL_MS,
    canCount,
    createTourRotation,
    pauseTour,
    handOverTour,
    tourProgress,
    tickTour,
    type TourGates,
    type TourRotation,
} from "./tour-rotation";

const open: TourGates = {
    inView: true,
    pageVisible: true,
    pointerOver: false,
    focusWithin: false,
};

const closed = (overrides: Partial<TourGates>): TourGates => ({ ...open, ...overrides });

function run(rotation: TourRotation, now: number, gates: TourGates = open) {
    return tickTour(rotation, now, gates);
}

describe("tour rotation", () => {
    it("starts at zero progress", () => {
        expect(tourProgress(createTourRotation())).toBe(0);
    });

    it("counts only while every gate is open", () => {
        const gates: TourGates = { ...open };
        expect(canCount(createTourRotation(), gates)).toBe(true);
        for (const blocked of [
            closed({ inView: false }),
            closed({ pageVisible: false }),
            closed({ pointerOver: true }),
            closed({ focusWithin: true }),
        ]) {
            expect(canCount(createTourRotation(), blocked)).toBe(false);
        }
    });

    it("does not advance while a gate is closed", () => {
        let rotation = createTourRotation();
        rotation = run(rotation, 0).rotation;
        const result = run(rotation, TOUR_INTERVAL_MS, closed({ inView: false }));
        expect(result.advance).toBe(false);
        expect(result.counting).toBe(false);
        expect(result.rotation.elapsed).toBe(0);
    });

    it("resumes from the elapsed time when the gates close and reopen", () => {
        let rotation = createTourRotation();
        rotation = run(rotation, 0).rotation;
        rotation = run(rotation, 1000).rotation;
        expect(rotation.elapsed).toBe(1000);

        // Away for 50 seconds: none of it may count.
        rotation = run(rotation, 51_000, closed({ pointerOver: true })).rotation;
        expect(rotation.elapsed).toBe(1000);

        // The first tick back sets the clock anchor without counting the gap.
        const resumed = run(rotation, 52_000);
        expect(resumed.rotation.elapsed).toBe(1000);
        rotation = run(resumed.rotation, 53_000).rotation;
        expect(rotation.elapsed).toBe(2000);
    });

    it("pauses explicitly until unpaused, regardless of gates", () => {
        let rotation = createTourRotation();
        rotation = run(rotation, 0).rotation;
        rotation = run(rotation, 2000).rotation;
        rotation = pauseTour(rotation, true);
        expect(canCount(rotation, open)).toBe(false);

        rotation = run(rotation, 12_000).rotation;
        expect(rotation.elapsed).toBe(2000);

        rotation = pauseTour(rotation, false);
        expect(canCount(rotation, open)).toBe(true);
        rotation = run(rotation, 13_000).rotation;
        expect(rotation.elapsed).toBe(2000);
        rotation = run(rotation, 14_000).rotation;
        expect(rotation.elapsed).toBe(3000);
    });

    it("still respects the other gates after unpausing", () => {
        const rotation = pauseTour(createTourRotation(), false);
        expect(canCount(rotation, closed({ focusWithin: true }))).toBe(false);
        expect(canCount(pauseTour(rotation, true), open)).toBe(false);
    });

    it("pauses on hand-over and restarts the current tab's interval on play", () => {
        let rotation = createTourRotation();
        rotation = run(rotation, 0).rotation;
        rotation = run(rotation, 5000).rotation;
        rotation = handOverTour(rotation);
        expect(rotation.paused).toBe(true);
        expect(canCount(rotation, open)).toBe(false);
        expect(tourProgress(rotation)).toBe(0);

        const held = run(rotation, 20_000);
        expect(held.advance).toBe(false);
        expect(held.counting).toBe(false);

        rotation = pauseTour(held.rotation, false);
        rotation = run(rotation, 30_000).rotation;
        const resumed = run(rotation, 30_000 + TOUR_INTERVAL_MS - 1);
        expect(resumed.advance).toBe(false);
        expect(run(resumed.rotation, 30_000 + TOUR_INTERVAL_MS).advance).toBe(true);
    });

    it("advances at the interval end and keeps cycling with wrap-around", () => {
        let rotation = createTourRotation();
        rotation = run(rotation, 0).rotation;
        let result = run(rotation, TOUR_INTERVAL_MS - 1);
        expect(result.advance).toBe(false);
        expect(tourProgress(result.rotation)).toBeCloseTo((TOUR_INTERVAL_MS - 1) / TOUR_INTERVAL_MS);

        result = run(result.rotation, TOUR_INTERVAL_MS);
        expect(result.advance).toBe(true);
        expect(result.rotation.elapsed).toBe(0);

        // Advance carries the small remainder into the next interval.
        result = run(result.rotation, TOUR_INTERVAL_MS + 250);
        expect(result.advance).toBe(false);
        expect(result.rotation.elapsed).toBe(250);
        result = run(result.rotation, TOUR_INTERVAL_MS * 2);
        expect(result.advance).toBe(true);
        expect(result.rotation.elapsed).toBe(0);
    });

    it("progress never exceeds one or goes below zero", () => {
        const rotation = { ...createTourRotation(), elapsed: 99_000 };
        expect(tourProgress(rotation)).toBe(1);
        expect(tourProgress({ ...rotation, elapsed: -10 })).toBe(0);
    });
});
