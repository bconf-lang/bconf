import { describe, expect, it } from "vitest";
import { shouldDismissSheet, sheetDragOffset } from "./sheet-drag";

describe("shouldDismissSheet", () => {
    it("closes after dragging past 30% of the sheet height", () => {
        expect(shouldDismissSheet({ offset: 300, velocity: 0, height: 1000 })).toBe(true);
        expect(shouldDismissSheet({ offset: 301, velocity: 0, height: 1000 })).toBe(true);
    });

    it("snaps back when the drag is short and slow", () => {
        expect(shouldDismissSheet({ offset: 299, velocity: 0, height: 1000 })).toBe(false);
        expect(shouldDismissSheet({ offset: 120, velocity: 0.2, height: 1000 })).toBe(false);
    });

    it("closes on a fast downward flick even when the distance is short", () => {
        expect(shouldDismissSheet({ offset: 60, velocity: 0.5, height: 1000 })).toBe(true);
        expect(shouldDismissSheet({ offset: 60, velocity: 0.9, height: 1000 })).toBe(true);
    });

    it("does not close for upward velocity or no movement", () => {
        expect(shouldDismissSheet({ offset: 60, velocity: -2, height: 1000 })).toBe(false);
        expect(shouldDismissSheet({ offset: 0, velocity: 2, height: 1000 })).toBe(false);
    });

    it("accepts custom thresholds", () => {
        expect(shouldDismissSheet({ offset: 200, velocity: 0, height: 1000, ratio: 0.2, velocityThreshold: 1 })).toBe(
            true
        );
        expect(shouldDismissSheet({ offset: 50, velocity: 1, height: 1000, ratio: 0.3, velocityThreshold: 1.5 })).toBe(
            false
        );
    });
});

describe("sheetDragOffset", () => {
    it("keeps downward movement and clamps upward movement at rest", () => {
        expect(sheetDragOffset(42)).toBe(42);
        expect(sheetDragOffset(0)).toBe(0);
        expect(sheetDragOffset(-18)).toBe(0);
    });
});
