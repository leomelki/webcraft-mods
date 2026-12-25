/** Offsets and scale relative to an anchor in the viewport. */
export interface Place { ax: number; ay: number; x: number; y: number; scale: number }

const EDGE = 4;
const GAP = 3;
const HOTBAR_HEIGHT = 48;
const MIN_SCALE_PERCENT = 50;

interface Box {
    left: number;
    top: number;
    right: number;
    bottom: number;
    slot?: LayoutSlot;
}

/** The lane order never changes when layout updates the automatic position. */
export class LayoutSlot {
    readonly order: number;
    readonly home: Place;
    readonly fitted: Place;
    saved?: Place;
    width = 0;
    height = 0;
    visible = false;

    constructor(home: Place) {
        this.order = home.y;
        this.home = { ...home };
        this.fitted = { ...home };
    }

    get fixed() { return this.saved !== undefined || this.home.ay !== 0; }
    get displayed() { return this.fixed ? this.fitted : this.home; }

    /** Fit to the current viewport without modifying the saved coordinates. */
    fit(width: number, height: number) {
        const { ax, ay, x, y, scale } = this.saved ?? this.home;
        const place = this.fitted;
        place.ax = ax;
        place.ay = ay;
        place.scale = Math.min(scale, width / (this.width || 1), height / (this.height || 1));
        const dx = width - this.width * place.scale;
        const dy = height - this.height * place.scale;
        place.x = Math.min(dx * (1 - ax), Math.max(-dx * ax, x));
        place.y = Math.min(dy * (1 - ay), Math.max(-dy * ay, y));
    }
}

/** Geometry only. Measurements go in once per tick, then the renderer applies the result. */
export class HudLayout {
    private readonly slots: LayoutSlot[] = [];
    // The center gets first choice, then both edges grow inwards.
    private readonly lanes = [.5, 0, 1].map(ax => ({ ax, slots: [] as LayoutSlot[] }));
    private readonly boxes: Box[] = [];
    private count = 0;
    private width = 0;
    private height = 0;
    private dirty = true;

    add(home: Place) {
        const slot = new LayoutSlot(home);
        this.slots.push(slot);
        if (home.ay === 0) {
            const lane = this.lanes.find(lane => lane.ax === home.ax);
            if (!lane) throw Error("Unsupported automatic HUD anchor " + home.ax);
            lane.slots.push(slot);
            lane.slots.sort((a, b) => a.order - b.order);
        }
        this.dirty = true;
        return slot;
    }

    measure(slot: LayoutSlot, width: number, height: number, visible: boolean, saved?: Place) {
        if (slot.width === width && slot.height === height && slot.visible === visible && slot.saved === saved) return;
        slot.width = width;
        slot.height = height;
        slot.visible = visible;
        slot.saved = saved;
        this.dirty = true;
    }

    /** Return true only if a new layout was computed. */
    arrange(width: number, height: number): boolean {
        if (width <= 0 || height <= 0) return false;
        if (!this.dirty && this.width === width && this.height === height) return false;
        this.width = width;
        this.height = height;
        this.count = 0;
        this.occupy(width / 2 - 6, height / 2 - 6, 12, 12);
        this.occupy(width / 2 - 93, height - HOTBAR_HEIGHT, 186, HOTBAR_HEIGHT);
        for (const slot of this.slots) {
            if (!slot.fixed) continue;
            slot.fit(width, height);
            if (!slot.visible) continue;
            const { x, y, ax, ay, scale } = slot.fitted;
            const w = slot.width * scale, h = slot.height * scale;
            if (w >= 1 && h >= 1) this.occupy(x + (width - w) * ax, y + (height - h) * ay, w, h);
        }

        // Reuse scratch rectangles. A failed trial must never move a widget.
        const fixed = this.count;
        let percent = 100;
        while (!this.pack(percent / 100, percent === MIN_SCALE_PERCENT)) {
            this.count = fixed;
            percent -= 5;
        }
        for (let i = fixed; i < this.count; i++) {
            const { slot, left, right, top } = this.boxes[i];
            const home = slot.home;
            home.x = left - (width - (right - left)) * home.ax;
            home.y = top;
            home.scale = percent / 100;
        }
        this.dirty = false;
        return true;
    }

    private occupy(x: number, y: number, width: number, height: number, slot?: LayoutSlot) {
        const box = this.boxes[this.count++] ??= { left: 0, top: 0, right: 0, bottom: 0 };
        box.left = x;
        box.top = y;
        box.right = x + width;
        box.bottom = y + height;
        box.slot = slot;
    }

    /** Jump past every overlapping box until this column has a gap. */
    private freeTop(x: number, y: number, w: number, h: number) {
        for (;;) {
            let next = y;
            for (let i = 0; i < this.count; i++) {
                const b = this.boxes[i];
                if (x < b.right + 1 && b.left < x + w + 1 && y < b.bottom + 1 && b.top < y + h + 1)
                    next = Math.max(next, b.bottom + GAP);
            }
            if (next === y) return y;
            y = next;
        }
    }

    private pack(scale: number, last: boolean): boolean {
        for (const { ax, slots } of this.lanes) {
            let y = EDGE, column = 0, widest = 0;
            for (const slot of slots) {
                if (slot.fixed || !slot.visible) continue;
                const w = slot.width * scale, h = slot.height * scale;
                if (w < 1 || h < 1) continue;
                for (;;) {
                    const x = ax === .5 ? (this.width - w) / 2
                        : ax === 0 ? EDGE + column : this.width - EDGE - column - w;
                    const fits = x >= 0 && x + w <= this.width && h <= this.height - 2 * EDGE;
                    if (fits) {
                        y = this.freeTop(x, y, w, h);
                        if (y + h <= this.height - EDGE) {
                            this.occupy(x, y, w, h, slot);
                            y += h + GAP;
                            widest = Math.max(widest, w);
                            break;
                        }
                        if (ax !== .5) {
                            column += (widest || w) + GAP;
                            widest = 0;
                            y = EDGE;
                            continue;
                        }
                    }
                    if (!last) return false;
                    this.placeInGap(slot, w, h);
                    break;
                }
            }
        }
        return true;
    }

    private placeInGap(slot: LayoutSlot, width: number, height: number) {
        for (let i = -1; i < this.count; i++) {
            const x = i === -1 ? EDGE : this.boxes[i].right + GAP;
            if (x + width > this.width) continue;
            const y = this.freeTop(x, EDGE, width, height);
            if (y + height > this.height) continue;
            this.occupy(x, y, width, height, slot);
            return;
        }
        // On a completely full screen, keep the widget reachable by the editor.
        this.occupy(Math.max(0, (this.width - width) * slot.home.ax), EDGE, width, height, slot);
    }
}
