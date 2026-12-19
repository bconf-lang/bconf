/**
 * Drag-to-dismiss for the "On this page" bottom sheet. A pointer gesture can start on a sheet's handle/header area, or on its
 * scrollable body when that list is at the top and the gesture moves downward. The sheet follows the finger downward;
 * releasing past the distance or velocity threshold calls the caller's close path, otherwise it snaps back.
 */

export const SHEET_DISMISS_RATIO = 0.3;
export const SHEET_DISMISS_VELOCITY = 0.5;

export type SheetRelease = {
    // Downward distance in pixels.
    offset: number;
    // Downward velocity in pixels per millisecond.
    velocity: number;
    // Sheet height in pixels.
    height: number;
    ratio?: number;
    velocityThreshold?: number;
};

/** Whether releasing a drag closes the sheet instead of snapping it back. */
export function shouldDismissSheet({
    offset,
    velocity,
    height,
    ratio = SHEET_DISMISS_RATIO,
    velocityThreshold = SHEET_DISMISS_VELOCITY,
}: SheetRelease): boolean {
    if (offset <= 0) {
        return false;
    }
    return offset >= height * ratio || velocity >= velocityThreshold;
}

/** Dragging only moves the sheet downward; upward movement is clamped at rest. */
export function sheetDragOffset(deltaY: number): number {
    return Math.max(0, deltaY);
}

type Sample = {
    y: number;
    time: number;
};

export type SheetDragOptions = {
    panel: HTMLElement;
    // Only start on an open sheet below the desktop breakpoint.
    canStart: () => boolean;
    // 0 at rest, up to 1 when the sheet has been dragged its full height.
    onProgress: (progress: number) => void;
    // Must use the existing sheet close path so focus, inert, scroll lock and the scrim stay in one place.
    onDismiss: () => void;
};

export type SheetDrag = {
    bind(): void;
    unbind(): void;
};

const DRAG_START_THRESHOLD = 4;
const VELOCITY_WINDOW = 120;
const VELOCITY_IDLE = 80;

export function createSheetDrag({ panel, canStart, onProgress, onDismiss }: SheetDragOptions): SheetDrag {
    let bound = false;
    let activePointer: number | null = null;
    let mode: "handle" | "body" | null = null;
    let scroller: HTMLElement | null = null;
    let startX = 0;
    let startY = 0;
    let dragging = false;
    let offset = 0;
    let height = 0;
    let samples: Sample[] = [];
    let captured: HTMLElement | null = null;
    let capturedPointer: number | null = null;
    let suppressClick = false;
    let suppressTimer: number | undefined;

    function releaseCapture(): void {
        if (captured && capturedPointer !== null) {
            try {
                if (captured.hasPointerCapture(capturedPointer)) {
                    captured.releasePointerCapture(capturedPointer);
                }
            } catch {
                // The pointer may already be gone, which is fine.
            }
        }
        captured = null;
        capturedPointer = null;
    }

    function detachWindowListeners(): void {
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", onPointerUp);
        window.removeEventListener("pointercancel", onPointerCancel);
    }

    function resetVisuals(): void {
        panel.removeAttribute("data-sheet-dragging");
        panel.style.translate = "";
        onProgress(0);
    }

    function clearDragState(): void {
        detachWindowListeners();
        releaseCapture();
        activePointer = null;
        mode = null;
        scroller = null;
        dragging = false;
        offset = 0;
        samples = [];
    }

    function cancelPending(): void {
        clearDragState();
    }

    function armClickSuppression(): void {
        suppressClick = true;
        window.clearTimeout(suppressTimer);
        suppressTimer = window.setTimeout(() => {
            suppressClick = false;
        }, 350);
    }

    function onClickCapture(event: MouseEvent): void {
        if (!suppressClick) {
            return;
        }
        suppressClick = false;
        window.clearTimeout(suppressTimer);
        event.preventDefault();
        event.stopPropagation();
    }

    function onDragStart(event: DragEvent): void {
        // Stop links inside the sheet from starting a native link drag when the pointer moves.
        event.preventDefault();
    }

    function recordSample(clientY: number, time: number): void {
        samples.push({ y: clientY, time });
        while (samples.length > 1 && time - samples[0]!.time > VELOCITY_WINDOW) {
            samples.shift();
        }
    }

    function updateOffset(clientY: number, time: number): void {
        offset = sheetDragOffset(clientY - startY);
        const progress = height > 0 ? Math.min(offset / height, 1) : 0;
        panel.style.translate = `0 ${offset}px`;
        onProgress(progress);
        recordSample(clientY, time);
    }

    function beginDrag(event: PointerEvent): void {
        dragging = true;
        height = panel.getBoundingClientRect().height || window.innerHeight;
        panel.setAttribute("data-sheet-dragging", "");
        armClickSuppression();
        try {
            panel.setPointerCapture(event.pointerId);
            captured = panel;
            capturedPointer = event.pointerId;
        } catch {
            // Pointer capture is optional; the window listeners still follow the gesture.
        }
    }

    function releaseVelocity(clientY: number, time: number): number {
        const recent = samples.filter((sample) => time - sample.time <= VELOCITY_WINDOW);
        const lastMove = recent.at(-1);
        if (!lastMove || time - lastMove.time > VELOCITY_IDLE) {
            return 0;
        }
        const first = recent[0]!;
        const dt = time - first.time;
        return dt > 0 ? (clientY - first.y) / dt : 0;
    }

    function finishDrag(dismiss: boolean): void {
        const wasDragging = dragging;
        if (wasDragging) {
            armClickSuppression();
        }
        clearDragState();
        if (!wasDragging) {
            return;
        }
        // Remove the inline offset before the close path toggles state, so the CSS transition animates from the
        // dragged position to rest or off screen.
        resetVisuals();
        if (dismiss) {
            onDismiss();
        }
    }

    function onPointerDown(event: PointerEvent): void {
        if (!bound || !canStart() || activePointer !== null) {
            return;
        }
        if (event.pointerType === "mouse" && event.button !== 0) {
            return;
        }
        const target = event.target instanceof Element ? event.target : null;
        if (!target) {
            return;
        }

        const handle = target.closest<HTMLElement>("[data-sheet-handle]");
        const scroll = target.closest<HTMLElement>("[data-sheet-scroll]");
        let nextMode: "handle" | "body";
        let nextScroller: HTMLElement | null = null;
        if (handle && panel.contains(handle)) {
            nextMode = "handle";
        } else if (scroll && panel.contains(scroll)) {
            if (scroll.scrollTop > 0) {
                return;
            }
            nextMode = "body";
            nextScroller = scroll;
        } else {
            return;
        }

        suppressClick = false;
        window.clearTimeout(suppressTimer);
        activePointer = event.pointerId;
        mode = nextMode;
        scroller = nextScroller;
        startX = event.clientX;
        startY = event.clientY;
        dragging = false;
        offset = 0;
        height = 0;
        samples = [{ y: event.clientY, time: performance.now() }];
        window.addEventListener("pointermove", onPointerMove);
        window.addEventListener("pointerup", onPointerUp);
        window.addEventListener("pointercancel", onPointerCancel);
    }

    function onPointerMove(event: PointerEvent): void {
        if (event.pointerId !== activePointer) {
            return;
        }
        if (!dragging) {
            const dx = event.clientX - startX;
            const dy = event.clientY - startY;
            if (Math.abs(dy) < DRAG_START_THRESHOLD && Math.abs(dx) < DRAG_START_THRESHOLD) {
                return;
            }
            if (Math.abs(dx) > Math.abs(dy)) {
                cancelPending();
                return;
            }
            if (mode === "body") {
                if (dy <= 0 || !scroller || scroller.scrollTop > 0) {
                    cancelPending();
                    return;
                }
            }
            beginDrag(event);
        }
        if (event.cancelable) {
            event.preventDefault();
        }
        updateOffset(event.clientY, performance.now());
    }

    function onPointerUp(event: PointerEvent): void {
        if (event.pointerId !== activePointer) {
            return;
        }
        if (!dragging) {
            cancelPending();
            return;
        }
        const time = performance.now();
        const releaseOffset = Math.max(offset, sheetDragOffset(event.clientY - startY));
        const velocity = releaseVelocity(event.clientY, time);
        const dismiss = shouldDismissSheet({ offset: releaseOffset, velocity, height: height || window.innerHeight });
        finishDrag(dismiss);
    }

    function onPointerCancel(event: PointerEvent): void {
        if (event.pointerId !== activePointer) {
            return;
        }
        finishDrag(false);
    }

    function bind(): void {
        if (bound) {
            return;
        }
        bound = true;
        panel.addEventListener("pointerdown", onPointerDown);
        panel.addEventListener("dragstart", onDragStart);
        panel.addEventListener("touchstart", onTouchStart, { passive: true });
        panel.addEventListener("touchmove", onTouchMove, { passive: false });
    }

    function unbind(): void {
        if (!bound) {
            return;
        }
        bound = false;
        panel.removeEventListener("pointerdown", onPointerDown);
        panel.removeEventListener("dragstart", onDragStart);
        panel.removeEventListener("touchstart", onTouchStart);
        panel.removeEventListener("touchmove", onTouchMove);
        // Click suppression stays armed: a drag that dismisses the sheet unbinds before its trailing click arrives.
        const wasDragging = dragging;
        clearDragState();
        if (wasDragging) {
            resetVisuals();
        }
    }

    // Touch browsers claim a vertical pan for scrolling (`touch-action: pan-y` on the list) and then cancel the pointer
    // gesture. While the list is at the top, a downward touch belongs to the sheet instead, so stop the scroll here.
    let touchStartY = 0;
    let touchScroller: HTMLElement | null = null;

    function onTouchStart(event: TouchEvent): void {
        const target = event.target instanceof Element ? event.target : null;
        const scroll = target?.closest<HTMLElement>("[data-sheet-scroll]");
        touchScroller = scroll && panel.contains(scroll) ? scroll : null;
        touchStartY = event.touches[0]?.clientY ?? 0;
    }

    function onTouchMove(event: TouchEvent): void {
        if (!touchScroller || !event.cancelable || !canStart()) {
            return;
        }
        const dy = (event.touches[0]?.clientY ?? touchStartY) - touchStartY;
        if (dragging || (dy > 0 && touchScroller.scrollTop <= 0)) {
            event.preventDefault();
        }
    }

    // Registered once: suppression must outlive unbind, which runs while a dismissing drag is still finishing.
    panel.addEventListener("click", onClickCapture, true);

    return { bind, unbind };
}
