import type { HudDrawing, HudNode, HudTools } from "webcraft";
import { theme } from "../core/theme";
import { Brush } from "./Brush";
import { faded, hovered, usable } from "./look";
import { smoothScroll } from "./options";
import { Glide } from "./motion";

/** A window onto a column that may be longer. The wheel, a finger or the bar at its side moves it. */
export class Scroll {
    readonly node: HudNode;
    readonly column: HudNode;
    /** The width that is left beside the bar. */
    readonly inner: number;
    private readonly _bar: HudDrawing;
    private readonly _glide: Glide;
    private _at = 0;
    constructor(ui: HudTools, x: number, y: number, width: number, readonly height: number, gap = 0, private readonly _moved?: (at: number) => void) {
        const thick = theme.sizes.scrollbar, brush = Brush.of(ui);
        this.inner = width - thick - 3;
        this.node = ui.group([], { clip: true, layout: { x, y, width, height } });
        usable(ui, this.node, { scroll: this });
        this.column = this.node.add(ui.column([], { layout: { width: this.inner, gap } }));
        this._glide = new Glide(ui.hud.scene, this.node, 0, at => {
            this.column.setLayout({ y: -at });
            this._bar.redraw();
        });
        const thumb = (most: number) => Math.min(height - 1, Math.max(14, height * height / (height + most)));
        const bar = this._bar = this.node.add(brush.draw(thick + 3, height, () => {
            const { most } = this;
            if (!most) return;
            const size = thumb(most), { accent, edge } = theme.colors;
            brush.round(3, (height - size) * Math.min(1, this._glide.value / most), thick, size, thick / 2, over.value ? faded(accent, 0.35 + 0.4 * over.value) : edge);
        }, width - thick - 3));
        const over = hovered(ui, bar);
        let grab = 0;
        usable(ui, bar, { hover: over.set, drag: (_x, y, start) => {
            const most = this.most;
            if (!most) return;
            const size = thumb(most), travel = height - size;
            if (start) {
                const relative = y - travel * this._glide.value / most;
                grab = relative >= 0 && relative <= size ? relative : size / 2;
            }
            this.to(most * (y - grab) / travel, false);
        } });
    }
    /** How far it can move. */
    get most() { return Math.max(0, this.column.desiredSize(this.inner)[1] - this.height); }
    /** Where it is going to be. */
    get at() { return this._at; }
    /** Pixel events already include the device's acceleration and momentum. Follow the
     * visible position directly, including when a gesture interrupts a keyboard glide. */
    wheel(mode: number, delta: number, screenHeight: number) {
        if (mode === WheelEvent.DOM_DELTA_PIXEL) {
            this.to(this._glide.value + delta * this.height / screenHeight, false);
            return;
        }
        const amount = delta * (mode === WheelEvent.DOM_DELTA_PAGE ? this.height : 12);
        // Rapid line events can arrive faster than the first animation frame.
        const pending = this._at - this._glide.value;
        const start = pending * amount < 0 ? this._glide.value : this._at;
        this.to(start + amount, smoothScroll.value && !pending);
    }
    by(distance: number) { this.to(this._at + distance); }
    /** `glide` is false when it follows a finger or the bar, which already move on their own. */
    to(at: number, glide = smoothScroll.value) {
        at = Math.max(0, Math.min(this.most, at));
        // The column may have become shorter, so the bar changes even when the place does not.
        this._bar.redraw();
        if (at === this._at) {
            if (!glide) this._glide.jump(at);
            return;
        }
        this._at = at;
        if (glide) this._glide.to(at, theme.motion.scroll); else this._glide.jump(at);
        this._moved?.(at);
    }
    /** Move just enough to see everything between two heights of the column. */
    show(top: number, bottom: number) { this.to(Math.max(bottom - this.height, Math.min(top, this._at))); }
}
