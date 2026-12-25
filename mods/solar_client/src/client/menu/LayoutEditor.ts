import HotbarScroll from "/js/mc/client/HotbarScroll";
import type GUI from "/js/mc/guis/GUI";
import type { HudPointerEvent } from "/js/mc/renderer/hud/HudNode";
import type WebMC from "/js/mc/WebMC";
import type { HudDrawing, HudNode, HudTools } from "webcraft";
import { theme } from "../core/theme";
import { type Place } from "../core/layout";
import { type Widget, widgets } from "../core/widget";
import type { Brush } from "./Brush";
import { action, faded, hovered, SolarButton, usable } from "./look";
import { type Box, placeOf, snap, snapped } from "./snap";
import { brand, cog, symbol, wordmark, wordmarkWidth } from "./symbols";
import { snapToGrid, showGuides } from "./options";
import { SolarScreen } from "./SolarScreen";

const SMALLEST = 0.5, LARGEST = 3;
const DOCK = 200, DOCK_HEIGHT = 48;
/** How far names stay from the window's edge and from the hotbar, and from each other. */
const EDGE_ROOM = 4, HOTBAR = 24, GAP = 3;

/** A widget that can be moved now, and where it is. */
interface Item extends Box {
    readonly widget: Widget;
    /** It shows nothing at the moment, so the editor draws its name, which is this wide. */
    empty: boolean;
    readonly nameWidth: number;
    /** It has its rectangle. The names of empty widgets get theirs last. */
    placed: boolean;
}

/** Moves and scales the widgets of the HUD on the living picture of the game. */
export class LayoutEditor extends SolarScreen {
    protected readonly shade = theme.colors.editorDim;
    items: Item[] = [];
    chosen?: Item;
    /** The buttons. They leave while the player moves something. */
    dock: HudNode;
    private _ui: HudTools;
    private _sheet: HudDrawing;
    private _brandHeight = 0;
    private _brandWidth = 0;
    private _words: HudDrawing;
    private _said = "";
    private _shortcuts: HudDrawing[] = [];
    private _reset: SolarButton;
    private _resetAll: SolarButton;
    private _over?: Item;
    private _hold?: "move" | "scale";
    /** Where the player holds the widget now. It is saved when they let go, so the lane that it left closes up only then. */
    private _live?: Place;
    /** Where the pointer took hold of the widget. */
    private _grabX = 0;
    private _grabY = 0;
    private _lineX = NaN;
    private _lineY = NaN;
    private readonly _wheel = new HotbarScroll();
    constructor(game: WebMC, previous: GUI, private readonly _mods: (target?: string) => void,
        private readonly _key: string, private readonly _first?: Widget) {
        super(game, previous);
    }

    protected draw(ui: HudTools, stage: HudNode) {
        const before = this.chosen?.widget ?? this._first, { brush } = this, small = theme.fonts.smallSize, middle = brush.snap(DOCK / 2);
        this._ui = ui;
        this._hold = this._live = undefined;
        this._brandHeight = 0;
        this._lineX = this._lineY = NaN;
        this.items = widgets.filter(widget => widget.feature.on && widget.entry.node).map(widget => ({
            widget, left: 0, top: 0, width: 0, height: 0, empty: false, ghost: false, placed: false,
            nameWidth: brush.measure(widget.feature.options.label, small) + 12
        }));
        this.chosen = this.items.find(item => item.widget === before);
        this._sheet = stage.add(ui.draw(0, 0, ({ list }) => {
            brush.list = list;
            this._paint(brush);
        }, { layout: { width: "100%", height: "100%" } }));
        this._sheet.onPointer = event => this._pointer(event);
        const mods = this._mods;
        const size = 10, length = wordmarkWidth(brush, size);
        const named = length <= DOCK - 8;
        this._brandWidth = Math.max(62, named ? length : 0);
        const backdrop = brush.draw(DOCK, DOCK_HEIGHT, () => {
            if (this.chosen || this._hold) return;
            const mark = this._brandHeight - 17;
            if (mark < 14) return;
            brand(brush, middle - mark / 2, -17 - mark, mark);
            if (named) wordmark(brush, middle - length / 2, -11, size);
        });
        this._words = brush.draw(DOCK, DOCK_HEIGHT, () => {
            brush.text(brush.fit(this._said, DOCK - 14), middle, 38, { align: "center" });
        });
        this._reset = action(ui, "Reset", 0, 16, 43, () => {
            if (this.chosen) this.reset(this.chosen);
        });
        this._resetAll = action(ui, "Reset all", 157, 16, 43, () => {
            for (const item of this.items) item.widget.reset();
            this._settle();
        });
        const exit = new SolarButton(brush, ui, "MODS", mods, 50, 10, 100, 28);
        this.dock = stage.add(ui.group([backdrop, this._words, this._reset, this._resetAll, exit], { layout: { x: 0, y: 0, width: DOCK, height: DOCK_HEIGHT, scale: 1 } }));
        this._shortcuts = [];
        for (const [i, id] of ["waypoints", "settings"].entries()) {
            const shortcut = this.dock.add(brush.draw(28, 28, () => {
                const { colors } = theme;
                brush.round(0, 0, 28, 28, 3, colors.button);
                brush.ring(0, 0, 28, 28, 3, over.value > .5 ? colors.accent : colors.edge);
                if (id === "settings") brush.symbol(cog, 8, 8, 12, colors.faint);
                else symbol(brush, id, 8, 8, 12);
                if (over.value) brush.text(i ? "Settings" : "Waypoints", 14, 31, { size: 7, align: "center" });
            }, i ? 154 : 18, 10));
            const over = hovered(ui, shortcut);
            this._shortcuts.push(usable(ui, shortcut, { hover: over.set, click: () => mods(id) }));
        }
        // Clicks beside the buttons do not reach a widget below.
        this.dock.onPointer = () => {};
        this._settle();
    }

    /** Work out where every widget is. Says whether one is somewhere else than before. */
    private _read() {
        const { width: windowWidth, height: windowHeight } = this._ui.hud.scene;
        let changed = false;
        for (const item of this.items) {
            const { node } = item.widget.entry, { width, height } = node.layout;
            // The layout has the newest numbers. The frame follows with the next picture.
            const fullWidth = typeof width === "number" ? width : node.frame.width, fullHeight = typeof height === "number" ? height : node.frame.height;
            const empty = fullWidth < 12 || fullHeight < 6 || !node.visible || node.opacity === 0;
            changed ||= empty !== item.empty;
            item.empty = empty;
            // While the player holds a widget, the names wait where they are.
            item.placed = !empty || this._hold !== undefined;
            if (empty && !(this._live && item === this.chosen)) continue;
            const place = this._placeOf(item), w = (empty ? item.nameWidth : fullWidth) * place.scale, h = (empty ? 14 : fullHeight) * place.scale;
            changed = put(item, place.x + (windowWidth - w) * place.ax, place.y + (windowHeight - h) * place.ay, w, h, false) || changed;
        }
        // The mark sits above the buttons. Shrink it, then hide it, before covering a real readout.
        const dock = this.dock.layout;
        const center = dock.x + DOCK * dock.scale / 2, half = this._brandWidth * dock.scale / 2 + GAP;
        let clearance = Math.min(79, (dock.y - 5) / dock.scale);
        for (const item of this.items) {
            if (item.empty || item.left >= center + half || item.left + item.width <= center - half || item.top >= dock.y) continue;
            clearance = Math.min(clearance, (dock.y - item.top - item.height - GAP) / dock.scale);
        }
        const brandHeight = clearance >= 31 ? Math.floor(clearance) : 0;
        if (brandHeight !== this._brandHeight) {
            this._brandHeight = brandHeight;
            (this.dock.children[0] as HudDrawing).redraw();
        }
        // The one that the player came for has the first choice.
        for (const item of this.items) if (!item.placed && item.widget === this._first) changed = this._name(item) || changed;
        for (const item of this.items) if (!item.placed) changed = this._name(item) || changed;
        return changed;
    }
    /**
     * An empty widget takes no room in the game, so others may lie where it would be. Its name goes to the nearest free
     * rectangle: down from its own place, then from the top, then in the columns beside. Without one it is left out.
     */
    private _name(item: Item) {
        const { width: windowWidth, height: windowHeight } = this._ui.hud.scene, { ax, ay, x, y, scale } = item.widget.place;
        const w = item.nameWidth * scale, h = 14 * scale, left = x + (windowWidth - w) * ax, top = y + (windowHeight - h) * ay;
        const lowest = windowHeight - HOTBAR - h, columns = Math.ceil(windowWidth / (w + GAP)) * 2;
        item.placed = true;
        if (top >= 0 && top + h <= windowHeight && left >= 0 && left + w <= windowWidth && !this._hit(item, left, top, w, h)) return put(item, left, top, w, h, false);
        for (let n = 0; n <= columns; n++) {
            // From the sides inwards, and from the middle to both sides.
            const step = ax === 0 ? n : ax === 1 ? -n : n % 2 ? (n + 1) / 2 : -n / 2, at = left + step * (w + GAP);
            if (at < 0 || at + w > windowWidth) continue;
            for (let from = n ? EDGE_ROOM : Math.max(EDGE_ROOM, top); ; from = EDGE_ROOM) {
                for (let down = from; down <= lowest;) {
                    const bottom = this._hit(item, at, down, w, h);
                    if (!bottom) return put(item, at, down, w, h, true);
                    down = bottom + GAP;
                }
                if (from === EDGE_ROOM) break;
            }
        }
        return put(item, 0, 0, 0, 0, true);
    }
    /** The lower edge of something that already lies in this rectangle, or 0. */
    private _hit(self: Item, left: number, top: number, width: number, height: number) {
        const { x, y, scale } = this.dock.layout;
        const center = x + DOCK * scale / 2, half = this._brandWidth * scale / 2;
        if (left < x + DOCK * scale + 2 && left + width > x - 2 && top < y + DOCK_HEIGHT * scale + 2 && top + height > y - 2) return y + DOCK_HEIGHT * scale;
        if (this._brandHeight && left < center + half + 2 && left + width > center - half - 2 && top < y && top + height > y - this._brandHeight * scale - 2) return y + DOCK_HEIGHT * scale;
        for (const item of this.items)
            if (item !== self && item.placed && left < item.left + item.width + 2 && left + width > item.left - 2 && top < item.top + item.height + 2 && top + height > item.top - 2) return item.top + item.height;
        return 0;
    }
    private _placeOf(item: Item): Place { return this._live && item === this.chosen ? this._live : item.widget.displayed; }
    /** After a change: read again, paint again. */
    private _moved() {
        this._read();
        this._sheet.redraw();
        this._say();
    }
    private _say() {
        const { chosen } = this, out = this.items.reduce((sum, item) => sum + Number(!item.width), 0);
        const said = !this.items.length ? "Switch on a readout first." : chosen
            ? this.brush.fit(chosen.widget.feature.options.label, DOCK - 56) + "  " + Math.round(this._placeOf(chosen).scale * 100) + "%"
            : out ? out + (out === 1 ? " empty widget has" : " empty widgets have") + " no room" : "Drag to move, scroll to resize";
        if (said !== this._said) {
            this._said = said;
            this._words.redraw();
        }
        this._reset.enabled = !!chosen?.widget.moved;
        this._resetAll.enabled = this.items.some(item => item.widget.moved);
        this._shortcuts[0].visible = !this._reset.enabled && !chosen;
        this._shortcuts[1].visible = !this._resetAll.enabled && !chosen;
        this._reset.visible = this._reset.enabled;
        this._resetAll.visible = this._resetAll.enabled;
        this._words.visible = !!chosen || !this.items.length || !!out;
        (this.dock.children[0] as HudDrawing).redraw();
    }
    /** Put the buttons where they cover no widget, and the names of empty ones around them. */
    private _settle() {
        const { width, height } = this._ui.hud.scene, x = Math.max(0, (width - DOCK) / 2);
        this._read();
        const free = (y: number) => !this.items.some(({ empty, left, top, width: w, height: h }) => !empty && left < x + DOCK && left + w > x && top + h + 5 > y && top < y + DOCK_HEIGHT + 5);
        const places = [0.5, 0.34, 0.66, 0.2, 0.8, 0.06].map(share => Math.round((height - DOCK_HEIGHT) * share));
        this.dock.setLayout({ x, y: places.find(free) ?? places[0], scale: Math.min(1, width / DOCK) });
        this.dock.visible = true;
        this._moved();
    }

    private _at(x: number, y: number) {
        for (let i = this.items.length - 1; i >= 0; i--) {
            const item = this.items[i];
            if (x >= item.left && y >= item.top && x < item.left + item.width && y < item.top + item.height) return item;
        }
        return undefined;
    }
    /** The corner that moves when the widget grows: the one away from the edge it holds on to. */
    private _cornerX(item: Item) { return this._placeOf(item).ax === 1 ? item.left : item.left + item.width; }
    private _cornerY(item: Item) { return this._placeOf(item).ay === 1 ? item.top : item.top + item.height; }

    private _pointer(event: HudPointerEvent) {
        const { x, y } = event, { chosen } = this;
        if (event.type === "down" && !event.button) {
            const reach = event.pointerType === "touch" ? 9 : 5;
            if (chosen && Math.abs(x - this._cornerX(chosen)) <= reach && Math.abs(y - this._cornerY(chosen)) <= reach) this._hold = "scale";
            else {
                this.chosen = this._at(x, y);
                this._hold = this.chosen ? "move" : undefined;
            }
            if (this._hold) {
                this._grabX = x - this.chosen.left;
                this._grabY = y - this.chosen.top;
            }
            this._moved();
        } else if (event.type === "move" && this._hold) {
            // A hand that shakes during a click must not take a widget out of its lane.
            if (!this._live && Math.hypot(x - this._grabX - chosen.left, y - this._grabY - chosen.top) < 2) return;
            this.dock.visible = false;
            if (this._hold === "move") this._drag(x - this._grabX, y - this._grabY, snapToGrid.value !== !!event.shiftKey);
            else this._pull(x, y);
        } else if (event.type === "up" || event.type === "cancel") {
            if (event.type === "cancel") this._hover(undefined);
            if (this._hold) this._release(event.type === "up");
        } else if (event.type === "down" && event.button === 2) {
            const item = this._at(x, y);
            if (item) this.reset(item);
        } else if (event.type === "move") this._hover(this._at(x, y));
    }
    private _hover(item?: Item) {
        if (item === this._over) return;
        this._over = item;
        this._sheet.redraw();
    }

    /** The player let go, or gave up. */
    private _release(keep: boolean) {
        const { chosen, _live: live } = this;
        this._hold = this._live = undefined;
        this._lineX = this._lineY = NaN;
        if (live && keep) chosen.widget.move(live);
        else if (live) chosen.widget.show(chosen.widget.displayed);
        this._settle();
    }
    protected override back() {
        if (!this._hold) return false;
        this._release(false);
        return true;
    }
    override onQuit() {
        if (this._live) this.chosen.widget.show(this.chosen.widget.displayed);
        this._hold = this._live = undefined;
        return super.onQuit();
    }
    private _put(item: Item, place: Place) {
        if (this._hold) item.widget.show(this._live = place);
        else item.widget.move(place);
        this._moved();
    }
    private _moveTo(item: Item, left: number, top: number) {
        const { width, height } = this._ui.hud.scene;
        this._put(item, placeOf(left, top, item.width, item.height, this._placeOf(item).scale, width, height));
    }

    /** Put the chosen widget here, or on a line nearby. */
    private _drag(left: number, top: number, magnet: boolean) {
        const { chosen, items } = this, { width, height } = this._ui.hud.scene;
        this._lineX = this._lineY = NaN;
        if (magnet) {
            snap(left, chosen.width, width, items, chosen, "left");
            left = snapped.at;
            this._lineX = snapped.line;
            snap(top, chosen.height, height, items, chosen, "top");
            top = snapped.at;
            this._lineY = snapped.line;
        }
        this._moveTo(chosen, left, top);
    }
    /** Scale the chosen widget until its corner is below the pointer. */
    private _pull(x: number, y: number) {
        const { chosen } = this, { ax, ay, scale } = this._placeOf(chosen);
        // From the point that stays where it is to the corner, now and at full size.
        const stayX = chosen.left + chosen.width * ax, stayY = chosen.top + chosen.height * ay;
        const farX = (this._cornerX(chosen) - stayX) / scale, farY = (this._cornerY(chosen) - stayY) / scale;
        this._scale(chosen, ((x - stayX) * farX + (y - stayY) * farY) / (farX * farX + farY * farY));
    }
    private _scale(item: Item, scale: number) {
        const place = this._placeOf(item);
        scale = Math.max(SMALLEST, Math.min(LARGEST, Math.round(scale * 20) / 20));
        if (scale === place.scale) return;
        const { width: windowWidth, height: windowHeight } = this._ui.hud.scene;
        const width = item.width / place.scale * scale, height = item.height / place.scale * scale;
        const left = item.left + (item.width - width) * place.ax, top = item.top + (item.height - height) * place.ay;
        const fits = left >= 0 && top >= 0 && left + width <= windowWidth && top + height <= windowHeight;
        // It keeps its edge, unless it would leave the window. A name that lies elsewhere stays there.
        this._put(item, fits && !item.ghost ? { ...place, scale } : placeOf(left, top, width, height, scale, windowWidth, windowHeight));
    }
    reset(item: Item) {
        item.widget.reset();
        this.chosen = item;
        this._settle();
    }

    private _paint(brush: Brush) {
        const { width, height } = this._ui.hud.scene, { colors, fonts: { smallSize: small }, shape } = theme, radius = Math.min(3, shape.controlRadius);
        if (showGuides.value) brush.ring(1, 1, width - 2, height - 2, 0, [.15,.91,.98,.85], .6);
        for (const item of this.items) {
            if (!item.width) continue;
            const { left, top, width: w, height: h, widget } = item, chosen = item === this.chosen, lit = chosen || item === this._over;
            if (item.empty) {
                brush.round(left, top, w, h, radius, faded(colors.sheet, 0.65));
                brush.text(brush.fit(widget.feature.options.label, w - 4, small), left + w / 2, top + (h - small) / 2, { size: small, align: "center", color: colors.faint });
            }
            if (lit) brush.round(left, top, w, h, radius, faded(colors.accent, 0.12));
            brush.ring(left - 1.5, top - 1.5, w + 3, h + 3, 0, lit ? faded(colors.accent, chosen ? 1 : 0.8) : [0,0,0,.52], chosen ? 1 : 0.5);
            if (!chosen) continue;
            const x = this._cornerX(item), y = this._cornerY(item);
            brush.round(x - 4, y - 4, 8, 8, 4, colors.knobOn);
            brush.round(x - 2.5, y - 2.5, 5, 5, 2.5, colors.accentDeep);
        }
        // Lines on the last pixel of the window would not be seen.
        if (this._lineX === this._lineX) brush.rect(Math.min(this._lineX, width - 1) - 0.25, 0, 0.5, height, colors.accentDeep);
        if (this._lineY === this._lineY) brush.rect(0, Math.min(this._lineY, height - 1) - 0.25, width, 0.5, colors.accentDeep);
    }

    protected wheel(event: WheelEvent) {
        const steps = this._wheel.consume(event), item = this._hold ? this.chosen : this._at(this.pointerX, this.pointerY) ?? this.chosen;
        if (!steps || !item?.width) return;
        this.chosen = item;
        this._scale(item, this._placeOf(item).scale - steps * 0.1);
        this._moved();
    }
    override tick() {
        super.tick();
        // The lane may have put it back.
        if (this._live) this.chosen.widget.show(this._live);
        // A widget grows and shrinks with what it shows.
        if (this._read()) this._sheet.redraw();
    }
    override key(event: KeyboardEvent) {
        if (event.code === this._key) {
            if (!event.repeat) this.close();
            return true;
        }
        const { items, chosen } = this, far = event.shiftKey ? 10 : 1;
        if (event.code === "Tab") {
            const step = event.shiftKey ? items.length - 1 : 1;
            for (let i = 0, at = items.indexOf(chosen); i < items.length; i++) {
                at = (at + step + items.length) % items.length;
                if (!items[at].width) continue;
                this.chosen = items[at];
                break;
            }
            this._moved();
            return true;
        }
        if (!chosen?.width || event.ctrlKey || event.altKey || event.metaKey) return;
        const { left, top } = chosen;
        switch (event.code) {
            case "ArrowLeft": this._moveTo(chosen, left - far, top); return true;
            case "ArrowRight": this._moveTo(chosen, left + far, top); return true;
            case "ArrowUp": this._moveTo(chosen, left, top - far); return true;
            case "ArrowDown": this._moveTo(chosen, left, top + far); return true;
            case "Delete": case "Backspace": this.reset(chosen); return true;
        }
        if (event.key === "+" || event.key === "-") {
            this._scale(chosen, this._placeOf(chosen).scale + (event.key === "+" ? 0.1 : -0.1));
            return true;
        }
    }
}

/** Give an item its rectangle. Says whether that is another one than before. */
function put(item: Item, left: number, top: number, width: number, height: number, ghost: boolean) {
    const changed = left !== item.left || top !== item.top || width !== item.width || height !== item.height;
    item.left = left;
    item.top = top;
    item.width = width;
    item.height = height;
    item.ghost = ghost;
    return changed;
}
