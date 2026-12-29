import { mod, type HudEntry, type HudNode, type HudTools } from "webcraft";
import type { GameSession } from "webcraft/game";
import type { Feature } from "./feature";
import { HudLayout, type LayoutSlot, type Place } from "./layout";
import { on } from "./moments";

/** Validate at the storage boundary before passing coordinates to the renderer. */
export function readLayout(value: unknown): Record<string, Place> {
    const result: Record<string, Place> = {};
    if (!value || typeof value !== "object" || Array.isArray(value)) return result;
    for (const [id, place] of Object.entries(value)) {
        if (!place || typeof place !== "object" || !/^[a-z][a-z0-9_]*$/.test(id)) continue;
        const { ax, ay, x, y, scale } = place;
        if (![ax, ay, x, y, scale].every(Number.isFinite) || ax < 0 || ax > 1 || ay < 0 || ay > 1 || scale <= 0 || scale > 3) continue;
        result[id] = { ax, ay, x, y, scale };
    }
    return result;
}

const saved = mod.stored<Record<string, Place>>("layout", {});
saved.value = readLayout(saved.value);
const registered: Widget[] = [];
const byId = new Map<string, Widget>();
export const widgets: readonly Widget[] = registered;
export const widgetFor = (id: string) => byId.get(id);

const layout = new HudLayout();
let scene: HudTools["hud"]["scene"] | undefined;

/** WebCraft ticks the readouts before Moments.tick. Collect all changes before packing. */
export function arrange() {
    if (!scene) return;
    const { width, height } = scene;
    for (const widget of widgets) widget.measure(width);
    if (!layout.arrange(width, height)) return;
    for (const widget of widgets) widget.show(widget.displayed);
}

on("tick", arrange);
on("joined", game => { scene = game.renderer.overlay.hud?.scene; });
on("left", () => { scene = undefined; });

export function restoreLayout(value: unknown) {
    saved.value = readLayout(value);
    saved.save();
    arrange();
}

type Updates = {
    tick?(node: HudNode, game: GameSession): void;
    frame?(node: HudNode, game: GameSession, now: number): void;
};

/** Connect one HUD registration to its saved anchor and automatic layout slot. */
export class Widget {
    readonly entry: HudEntry;
    private readonly slot: LayoutSlot;

    constructor(readonly feature: Feature, home: Place, create: (ui: HudTools) => HudNode, update: Updates) {
        this.slot = layout.add(home);
        this.entry = mod.hud(feature.id, {
            anchor: "free",
            create: ui => {
                scene = ui.hud.scene;
                const node = create(ui);
                this.apply(node, this.displayed);
                return node;
            },
            ...update
        });
        this.entry.visible = feature.on;
        feature.enabled.onChange(enabled => {
            this.entry.visible = enabled;
            arrange();
        });
        registered.push(this);
        byId.set(feature.id, this);
    }

    get home() { return this.slot.home; }
    get moved() { return saved.value[this.feature.id] !== undefined; }
    get place() { return saved.value[this.feature.id] ?? this.home; }
    get displayed() { return this.slot.displayed; }

    measure(available: number) {
        const { node, visible } = this.entry;
        const size = visible && node?.opacity ? node.desiredSize(available) : undefined;
        layout.measure(this.slot, size?.[0] ?? 0, size?.[1] ?? 0, !!size, saved.value[this.feature.id]);
    }

    /** Preview a drag without persisting it. */
    show(place: Place) {
        if (this.entry.node) this.apply(this.entry.node, place);
    }

    move(place: Place) {
        saved.value[this.feature.id] = { ...place };
        saved.save();
        arrange();
    }

    reset() {
        delete saved.value[this.feature.id];
        saved.save();
        arrange();
    }

    private apply(node: HudNode, { ax, ay, x, y, scale }: Place) {
        const current = node.layout;
        if (current.x === x && current.y === y && current.scale === scale &&
            current.anchorX === ax && current.anchorY === ay && current.pivotX === ax && current.pivotY === ay) return;
        node.setLayout({ anchorX: ax, pivotX: ax, anchorY: ay, pivotY: ay, x, y, scale });
    }
}
