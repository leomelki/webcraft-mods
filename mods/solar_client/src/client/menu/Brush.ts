// Paints text, shapes and vector symbols into a shared texture at the current display scale.

import type { HudImageLease } from "/js/mc/renderer/hud/HudAtlas";
import type HudDrawList from "/js/mc/renderer/hud/HudDrawList";
import HudFont, { type HudGlyph, type HudTextLayout, type HudTextRun } from "/js/mc/renderer/hud/HudFont";
import HudTextPainter from "/js/mc/renderer/hud/HudTextPainter";
import type { HudRegion } from "/js/mc/renderer/hud/HudTexture";
import HudText from "/js/mc/renderer/hud/widgets/HudText";
import type InGameHud from "/js/mc/renderer/overlay/InGameHud";
import type { HudNode, HudTools } from "webcraft";
import { type Color, theme } from "../core/theme";
import { families, loadFonts } from "./fonts";
import { gameFont } from "./options";

const WHITE: Color = [1, 1, 1, 1];
/** Letters are measured this large, so that rounding does not matter. */
const RULER = 100;
type Role = "text" | "title";
interface Box extends HudRegion { width: number; height: number }

/** A font of the browser as the HUD wants it. Each letter is drawn when it is first needed. */
class SmoothFont extends HudFont {
    private readonly _names = new Map<HudGlyph, string>();
    private readonly _pairs = new Map<string, number>();
    private readonly _size: number;
    private readonly _wide: (text: string) => number;
    private readonly _scale: number;
    constructor(brush: Brush, role: Role, size: number, scale: number) {
        const css = brush.css(role), wide = (text: string) => brush.ruler(css, text) / RULER * size;
        const known = new Map<string, HudGlyph>();
        super(known, size, wide(" "), brush.white, character => {
            const glyph = character === " " ? undefined : brush.letter(css, character, size, wide(character), scale);
            if (glyph) {
                known.set(character, glyph);
                this._names.set(glyph, character);
            }
            return glyph;
        });
        this._size = size;
        this._wide = wide;
        this._scale = scale;
    }
    override layout(runs: readonly HudTextRun[], size: number, wrap?: number, line?: number, align?: "left" | "center" | "right"): HudTextLayout {
        const made = super.layout(runs, size, wrap, line, align);
        let shift = 0, row = NaN, before = "", width = 0;
        for (const placed of made.glyphs as unknown as { x: number; y: number; advance: number; glyph?: HudGlyph }[]) {
            const name = placed.glyph ? this._names.get(placed.glyph) ?? "" : " ";
            if (placed.y !== row) { row = placed.y; shift = 0; before = ""; }
            if (before) shift += this._closer(before, name);
            before = name;
            // Letters sit on whole pixels. The rounding does not add up, because each place is worked out on its own.
            placed.x = Math.round((placed.x + shift * size / this._size) * this._scale) / this._scale;
            width = Math.max(width, placed.x + placed.advance);
        }
        return { ...made, width: made.glyphs.length ? width : made.width };
    }
    /** How much closer two letters stand than their widths say, as in "To". */
    private _closer(a: string, b: string) {
        const pair = a + b;
        let closer = this._pairs.get(pair);
        if (closer === undefined) this._pairs.set(pair, closer = this._wide(pair) - this._wide(a) - this._wide(b));
        return closer;
    }
}

interface Words { size?: number; color?: Color; align?: "left" | "center" | "right"; role?: Role }

export class Brush {
    private static readonly _all = new WeakMap<InGameHud, Brush>();
    static of(ui: HudTools) {
        let brush = this._all.get(ui.hud);
        if (!brush) this._all.set(ui.hud, brush = new Brush(ui));
        return brush;
    }
    /** What the next calls paint on. */
    list: HudDrawList;
    /** Pixels of the screen in one GUI pixel. */
    scale = 0;
    /** Text on a scaled panel is rasterized at its displayed size. */
    textScale = 1;
    white: HudRegion;
    /** Called when the page is ready, or has to be painted anew. */
    onready?: () => void;
    private _lease?: HudImageLease;
    private _asked = 0;
    private _x = 0;
    private _y = 0;
    private _row = 0;
    private readonly _boxes = new Map<string, Box | undefined>();
    private readonly _fonts = new Map<string, HudFont>();
    private readonly _canvas = document.createElement("canvas");
    private readonly _context = this._canvas.getContext("2d", { willReadFrequently: true });
    private readonly _measure = document.createElement("canvas").getContext("2d");
    private readonly _caps = new Map<string, number>();
    private constructor(private readonly _ui: HudTools) { this.white = _ui.hud.white; }

    /** Reset the raster cache when the display scale changes. */
    begin() {
        this.textScale = 1;
        const { game, hud: { scene } } = this._ui, canvas = game.renderer.canvasElement;
        const zoom = scene.bounds(scene.root).width / scene.width;
        const scale = zoom * (game.host ? game.host.rendering?.pixelRatio ?? devicePixelRatio : canvas.width / game.viewWidth) || 1;
        const side = scale > 3 ? 2048 : 1024;
        if (side > this._asked) this._ask(side);
        if (scale === this.scale) return;
        this.scale = scale;
        this._clear();
    }
    /** The page belongs to the game's atlas, which frees it together with the HUD. */
    private _ask(side: number) {
        this._asked = side;
        const empty = document.createElement("canvas");
        empty.width = empty.height = side;
        // The canvas needs a context before it can be copied.
        empty.getContext("2d");
        const { atlas } = this._ui.hud;
        void atlas.acquireRendered("solar_client/page/" + side, async upload => {
            await loadFonts();
            upload(empty);
        }, undefined, undefined, { blur: true, clamp: true }).then(lease => {
            if (side !== this._asked) { lease.release(); return; }
            this._lease?.release();
            this._lease = lease;
            this._clear();
            this.onready?.();
        }, error => { console.warn("[solar_client] The menu is painted without its own font and shapes.", error); });
    }
    private _clear() {
        this._boxes.clear();
        this._fonts.clear();
        this._caps.clear();
        this._x = this._y = this._row = 0;
        const dot = this._paint(4, 4, context => { context.fillRect(0, 0, 4, 4); });
        this.white = dot ? { texture: dot.texture, x: dot.x + 1, y: dot.y + 1, width: 2, height: 2 } : this._ui.hud.white;
    }
    /** Draw something on a free place of the page. The size is in pixels of the screen. */
    private _paint(width: number, height: number, draw: (context: CanvasRenderingContext2D) => void): Box | undefined {
        const page = this._lease?.region;
        if (!page || width < 1 || height < 1 || width + 2 > page.width) return undefined;
        if (this._x + width + 2 > page.width) {
            this._x = 0;
            this._y += this._row;
            this._row = 0;
        }
        if (this._y + height + 2 > page.height) {
            // Full. A larger page follows once, and until then this one thing is not seen.
            if (this._asked < 2048) this._ask(2048);
            return undefined;
        }
        // An empty line around it keeps what lies beside it out, also what was there before.
        this._canvas.width = width + 2;
        this._canvas.height = height + 2;
        this._context.fillStyle = "#fff";
        this._context.translate(1, 1);
        draw(this._context);
        const box = { texture: page.texture, x: page.x + this._x + 1, y: page.y + this._y + 1, width, height };
        this._ui.hud.atlas.update({ ...box, x: box.x - 1, y: box.y - 1, width: width + 2, height: height + 2 }, this._canvas);
        this._x += width + 2;
        this._row = Math.max(this._row, height + 2);
        return box;
    }
    private _box(key: string, make: () => Box | undefined) {
        if (!this._boxes.has(key)) this._boxes.set(key, make());
        return this._boxes.get(key);
    }

    // Letters

    /** The font for a role as a stylesheet writes it, or "" for the game's own font. */
    family(role: Role = "text") { return gameFont.value || !this._lease ? "" : families[role]; }
    css(role: Role) { return Math.round(role === "title" ? theme.fonts.titleWeight : theme.fonts.textWeight) + " " + RULER + "px " + this.family(role); }
    ruler(css: string, text: string) {
        if (this._measure.font !== css) this._measure.font = css;
        return this._measure.measureText(text).width;
    }
    letter(css: string, character: string, size: number, advance: number, scale: number): HudGlyph | undefined {
        const font = css.replace(RULER + "px", (size * scale).toFixed(2) + "px"), context = this._measure;
        context.font = font;
        const { actualBoundingBoxLeft: left, actualBoundingBoxRight: right, actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } = context.measureText(character);
        const before = Math.ceil(left) + 1, above = Math.ceil(up) + 1, width = before + Math.ceil(right) + 1, height = above + Math.ceil(down) + 1;
        const region = this._paint(width, height, brush => {
            brush.font = font;
            brush.fillText(character, before, above);
        });
        if (!region) return undefined;
        let caps = this._caps.get(font);
        if (caps === undefined) this._caps.set(font, caps = context.measureText("H").actualBoundingBoxAscent);
        // Capitals lie in the middle of their line, whatever the font is.
        const baseline = Math.round((size * scale + caps) / 2);
        return { region, width: width / scale, height: height / scale, advance, xOffset: -before / scale, yOffset: (baseline - above) / scale };
    }
    font(size: number, role: Role = "text"): HudFont {
        if (!this.family(role)) return this._ui.hud.font;
        const pixels = this.scale * this.textScale;
        const key = role + size + "/" + pixels;
        let font = this._fonts.get(key);
        if (!font) this._fonts.set(key, font = new SmoothFont(this, role, size, pixels));
        return font;
    }
    private _shadow(role: Role) { return !this.family(role); }
    /** A widget with text that can have several lines. */
    words(text: string, { size = theme.fonts.textSize, color = theme.colors.text, role = "text", ...options }: Words & { width?: number; wrap?: boolean; y?: number; x?: number } = {}) {
        const { width, x, y, ...rest } = options;
        return new HudText(this.font(size, role), this.white, text, {
            ...rest, size, color, lineHeight: size * 1.28, shadow: this._shadow(role), layout: { width, x, y }
        });
    }
    measure(text: string, size: number = theme.fonts.textSize, role: Role = "text") { return this.font(size, role).prepare(text, size).width; }
    /** The text, or its beginning when there is no room for all of it. */
    fit(text: string, width: number, size: number = theme.fonts.textSize, role: Role = "text") {
        if (this.measure(text, size, role) <= width) return text;
        const suffix = "...";
        if (this.measure(suffix, size, role) > width) return "";
        // Keep surrogate pairs intact, including in custom profile and waypoint names.
        const letters = Array.from(text);
        let lo = 0, hi = letters.length;
        while (lo < hi) {
            const mid = Math.ceil((lo + hi) / 2);
            if (this.measure(letters.slice(0, mid).join("").trimEnd() + suffix, size, role) <= width) lo = mid;
            else hi = mid - 1;
        }
        return letters.slice(0, lo).join("").trimEnd() + suffix;
    }
    text(text: string, x: number, y: number, { size = theme.fonts.textSize, color = theme.colors.text, align = "left", role = "text" }: Words = {}) {
        const font = this.font(size, role), { glyphs, width } = font.prepare(text, size);
        const from = align === "center" ? x - width / 2 : align === "right" ? x - width : x;
        HudTextPainter.draw(this.list, font.white ?? this.white, glyphs, size, size / font.height, color, this._shadow(role), this.snap(from), this.snap(y));
        return width;
    }
    /** The nearest whole pixel of the screen. */
    snap(value: number) { return Math.round(value * this.scale) / this.scale; }

    // Shapes

    rect(x: number, y: number, width: number, height: number, color: Color) { this.list.image(this.white, x, y, width, height, color); }
    /** A nine-slice: corners keep their size, the rest stretches. Sizes of the borders are in pixels of the screen. */
    private _slices(box: HudRegion, x: number, y: number, width: number, height: number, [left, top, right, bottom]: readonly number[], color: Color) {
        const shrink = Math.min(1, width * this.scale / (left + right || 1), height * this.scale / (top + bottom || 1)) / this.scale;
        const fromX = [0, left, box.width - right, box.width], fromY = [0, top, box.height - bottom, box.height];
        const toX = [0, left * shrink, width - right * shrink, width], toY = [0, top * shrink, height - bottom * shrink, height];
        for (let row = 0; row < 3; row++) for (let column = 0; column < 3; column++) {
            const w = fromX[column + 1] - fromX[column], h = fromY[row + 1] - fromY[row];
            if (w <= 0 || h <= 0) continue;
            // What is stretched starts in the middle of its first pixel. From its edge on, the corner beside it would shine in.
            const insetX = column === 1 && w > 1 ? 0.5 : 0, insetY = row === 1 && h > 1 ? 0.5 : 0;
            this.list.image({ texture: box.texture, x: box.x + fromX[column] + insetX, y: box.y + fromY[row] + insetY, width: w - insetX * 2, height: h - insetY * 2 },
                x + toX[column], y + toY[row], toX[column + 1] - toX[column], toY[row + 1] - toY[row], color);
        }
    }
    round(x: number, y: number, width: number, height: number, radius: number, color: Color) {
        const r = Math.round(Math.min(radius, width / 2, height / 2) * this.scale);
        const box = r > 0 ? this._box("round" + r, () => this._paint(r * 2 + 2, r * 2 + 2, context => {
            context.beginPath();
            context.roundRect(0, 0, r * 2 + 2, r * 2 + 2, r);
            context.fill();
        })) : undefined;
        if (box) this._slices(box, x, y, width, height, [r, r, r, r], color);
        else this.rect(x, y, width, height, color);
    }
    /** Flush top edge for a colored footer inside a rounded card. */
    footer(x: number, y: number, width: number, height: number, radius: number, color: Color) {
        const r = Math.round(Math.min(radius, width / 2, height / 2) * this.scale);
        const box = r > 0 ? this._box("footer" + r, () => this._paint(r * 2 + 2, r + 2, context => {
            context.beginPath();
            context.roundRect(0, 0, r * 2 + 2, r + 2, [0, 0, r, r]);
            context.fill();
        })) : undefined;
        if (box) this._slices(box, x, y, width, height, [r, 0, r, r], color);
        else this.rect(x, y, width, height, color);
    }
    /** The border of a rounded rectangle, inside its edge. */
    ring(x: number, y: number, width: number, height: number, radius: number, color: Color, thickness: number = theme.shape.border) {
        if (!thickness) return;
        const r = Math.round(Math.min(radius, width / 2, height / 2) * this.scale), line = Math.max(1, Math.round(thickness * this.scale)), side = Math.max(r, line);
        const box = this._box("ring" + r + " " + line, () => this._paint(side * 2 + 2, side * 2 + 2, context => {
            context.beginPath();
            context.roundRect(0, 0, side * 2 + 2, side * 2 + 2, r);
            context.roundRect(line, line, (side - line) * 2 + 2, (side - line) * 2 + 2, Math.max(0, r - line));
            context.fill("evenodd");
        }));
        if (box) { this._slices(box, x, y, width, height, [side, side, side, side], color); return; }
        const thin = line / this.scale;
        this.rect(x, y, width, thin, color);
        this.rect(x, y + height - thin, width, thin, color);
        this.rect(x, y + thin, thin, height - thin * 2, color);
        this.rect(x + width - thin, y + thin, thin, height - thin * 2, color);
    }
    /** A soft shadow around a rounded rectangle. */
    shadow(x: number, y: number, width: number, height: number, radius: number, reach: number = theme.shape.shadow, drop = 0) {
        if (!reach) return;
        // Nobody sees the pixels of something soft, so a small picture is enough.
        const far = Math.round(reach), r = Math.round(radius), side = far * 2 + r, size = side * 2 + 2;
        const box = this._box("shadow" + far + " " + r, () => this._paint(size, size, context => {
            context.shadowColor = "#fff";
            context.shadowBlur = far;
            context.shadowOffsetX = size * 2;
            context.beginPath();
            context.roundRect(far - size * 2, far, size - far * 2, size - far * 2, r);
            context.fill();
        }));
        if (!box) return;
        const keep = this.scale;
        // The picture has one pixel for each GUI pixel.
        this.scale = 1;
        this._slices(box, x - far, y - far + drop, width + far * 2, height + far * 2, [side, side, side, side], theme.colors.shadow);
        this.scale = keep;
    }
    private _ramp() {
        return this._box("ramp", () => this._paint(64, 3, context => {
            for (let i = 0; i < 64; i++) {
                context.globalAlpha = i / 63;
                context.fillRect(i, 0, 1, 3);
            }
        }));
    }
    /** From the second colour to the accent, as the sky does before sunrise. */
    dawn(x: number, y: number, width: number, height: number, opacity = 1) {
        const { accentDeep: from, accent: to } = theme.colors, box = this._ramp();
        this.rect(x, y, width, height, [from[0], from[1], from[2], from[3] * opacity]);
        if (box) this.list.image({ ...box, x: box.x + 0.5, y: box.y + 1, width: 63, height: 1 }, x, y, width, height, [to[0], to[1], to[2], to[3] * opacity]);
    }
    /** One shared alpha ramp gives both HSV axes without allocating a texture per hue. */
    saturationValue(x: number, y: number, width: number, height: number, hue: Color) {
        this.rect(x, y, width, height, WHITE);
        const box = this._ramp();
        if (box) {
            const ramp = { ...box, x: box.x + .5, y: box.y + 1, width: 63, height: 1 };
            this.list.image(ramp, x, y, width, height, hue);
            this.list.affineImage(ramp, x + width, y, 0, height, -width, 0, [0, 0, 0, 1]);
        } else {
            for (let i = 0; i < 32; i++) this.rect(x + width * i / 32, y, width / 32, height, [hue[0], hue[1], hue[2], i / 31]);
            for (let i = 0; i < 32; i++) this.rect(x, y + height * i / 32, width, height / 32, [0, 0, 0, i / 31]);
        }
    }
    line(fromX: number, fromY: number, toX: number, toY: number, color: Color, thickness = 1) {
        const dx = toX - fromX, dy = toY - fromY, length = Math.hypot(dx, dy) || 1, sideX = -dy / length * thickness, sideY = dx / length * thickness;
        this.list.affineImage(this.white, fromX - sideX / 2, fromY - sideY / 2, dx, dy, sideX, sideY, color);
    }
    /** An arrow to the left or right, `size` wide. */
    chevron(x: number, y: number, right: boolean, color: Color, size = 3) {
        const tip = right ? x + size : x, end = right ? x : x + size;
        this.line(end, y - size, tip, y, color, 1.1);
        this.line(tip, y, end, y + size, color, 1.1);
    }
    cross(x: number, y: number, size: number, color: Color) {
        this.line(x - size, y - size, x + size, y + size, color, 1.1);
        this.line(x + size, y - size, x - size, y + size, color, 1.1);
    }

    /** Rasterise a 24-unit symbol once at the current display scale. */
    symbol(path: string, x: number, y: number, size: number, color: Color = WHITE, filled = false) {
        const pixels = Math.ceil(size * this.scale);
        const box = this._box("symbol " + pixels + filled + path, () => this._paint(pixels, pixels, context => {
            context.scale(pixels / 24, pixels / 24);
            context.strokeStyle = "#fff";
            context.lineCap = context.lineJoin = "round";
            context.lineWidth = 2.25;
            if (filled) context.fill(new Path2D(path));
            else context.stroke(new Path2D(path));
        }));
        if (box) this.list.image(box, this.snap(x), this.snap(y), size, size, color);
    }

    /** A widget that a function paints. Call its redraw() when what it shows has changed. */
    draw(width: number, height: number, paint: (brush: Brush) => void, x = 0, y = 0) {
        return this._ui.draw(width, height, ({ list }) => {
            this.list = list;
            paint(this);
        }, { layout: { x, y } });
    }
    /** A place that holds others. */
    group(children: HudNode[], x: number, y: number, width: number, height: number) { return this._ui.group(children, { layout: { x, y, width, height } }); }
}
