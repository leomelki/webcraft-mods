import Slot from "/js/mc/client/inventories/PlayerInventorySlot";
import type ComponentItemStack from "/js/mc/client/items/modern/ComponentItemStack";
import { whileOn } from "../core/moments";
import { playing } from "../visuals/playing";
import HudDebugInfo from "/js/mc/renderer/overlay/HudDebugInfo";
import { Mixin, mod, rgba, type HudDrawing } from "webcraft";
import { feature } from "../core/feature";
import { readout } from "../core/readout";
import { Widget } from "../core/widget";
import { HUD_BACKGROUND, HUD_TEXT } from "../core/theme";
import { cached, title } from "./format";

export const pack = feature("pack_display");
const extension = pack.setting("extension", { label: "Show File Extension", default: false });
const basePack = pack.setting("default", { label: "Show Default Pack", default: true });
let source: string, label: string;
for (const option of [extension, basePack]) option.onChange(() => { source = undefined; });
readout(pack, { ax: 0, ay: 0, x: 0, y: 12 }, game => {
    const current = game.configuration.resourcePacks[0] || "default.zip";
    if (source !== current) {
        source = current;
        const name = current.split(/[\\/]/).pop();
        label = name === "default.zip" && !basePack.value ? "" : (extension.value ? name : name.replace(/\.zip$/i, "")).slice(0, 30);
    }
    return label;
});

export const tracker = feature("tracker");
const additions = tracker.setting("added", { label: "Show Items Added", default: true });
const losses = tracker.setting("lost", { label: "Show Items Removed", default: true });
const duration = tracker.setting("duration", { label: "Duration", default: 4, min: 1, max: 15, format: n => n + " s" });
const limit = tracker.setting("limit", { label: "Maximum Lines", default: 5, min: 1, max: 10 });
const background = tracker.setting("background", { label: "Background", default: true });
let before = new Map<string, number>(), after = new Map<string, number>();
let inventory: object;
const changes: { label: string; positive: boolean; tick: number }[] = [];
tracker.enabled.onChange(() => { inventory = undefined; });
const green = [.4, 1, .4, 1] as const, red = [1, .34, .34, 1] as const;
const feed = new Widget(tracker, { ax: 0, ay: 0, x: 0, y: 13, scale: 1 }, ui => {
    inventory = undefined;
    return ui.draw(0, 0, draw => {
        if (background.value) draw.rect(0, 0, feed.entry.node.frame.width, changes.length * 11 + 2, HUD_BACKGROUND);
        for (let i = 0; i < changes.length; i++) {
            const row = changes[i], y = 2 + i * 11;
            draw.text(row.positive ? "[+]" : "[-]", 2, y, { size: 8, color: row.positive ? green : red, shadow: true });
            draw.text(row.label, 21, y, { size: 8, color: HUD_TEXT, shadow: true });
        }
    });
}, { tick(node, game) {
    const inv = game.player.inventory, tick = game.ticks, first = inventory !== inv;
    inventory = inv;
    after.clear();
    for (let slot = Slot.HEAD; slot <= Slot.OFF_HAND; slot++) {
        const stack = inv.getItem(slot) as ComponentItemStack;
        if (stack) after.set(stack.itemName, (after.get(stack.itemName) ?? 0) + stack.amount);
    }
    let dirty = first;
    if (first) changes.length = 0;
    else {
        for (const id of before.keys()) if (!after.has(id)) after.set(id, 0);
        for (const [id, count] of after) {
            const delta = count - (before.get(id) ?? 0);
            if (count === 0) after.delete(id);
            if (!delta || !(delta > 0 ? additions.value : losses.value)) continue;
            changes.unshift({ tick, label: Math.abs(delta) + " " + title(id), positive: delta > 0 });
            dirty = true;
        }
    }
    const swap = before;
    before = after;
    after = swap;
    while (changes.length && (changes.length > limit.value || tick - changes[changes.length - 1].tick >= duration.value * 20)) {
        changes.pop();
        dirty = true;
    }
    if (!dirty) return;
    let width = 0;
    for (const row of changes) width = Math.max(width, 24 + game.renderer.overlay.hud.font.prepare(row.label, 8).width);
    node.setLayout({ width, height: width ? changes.length * 11 + 2 : 0 });
    (node as HudDrawing).redraw();
} });
background.onChange(() => (feed.entry.node as HudDrawing)?.redraw());

export const actionBar = feature("action_bar");
export const rise = actionBar.setting("height", { label: "Vertical Offset", min: -35, max: 80, default: 0 });
const size = actionBar.setting("size", { label: "Scale", default: 100, min: 50, max: 200, step: 5, format: n => n + "%" });
function positionBar() {
    const chat = playing?.renderer.overlay.hud?.chat;
    if (!chat) return;
    const bar = chat["_action"];
    const y = chat["_viewportHeight"] - chat["_bottom"] - 68 - (actionBar.on ? rise.value : 0);
    const scale = actionBar.on ? size.value / 100 : 1;
    if (bar.layout.y !== y || (bar.layout.scale ?? 1) !== scale) bar.setLayout({ y, scale });
}
whileOn(actionBar, "tick", positionBar);
for (const option of [actionBar.enabled, rise, size]) option.onChange(positionBar);

export const debug = feature("debug_display");
export const left = debug.setting("info", { label: "Game, Player and World Info", default: true });
const right = debug.setting("system", { label: "System and Target Info", default: true });
const axes = debug.setting("axes", { label: "Direction Axes", default: true });
const chart = debug.setting("chart", { label: "Frame Chart", default: true });
@Mixin
class SolarDebug extends HudDebugInfo {
    override update(elapsedMs: number) {
        super.update(elapsedMs);
        this["_left"].visible = !debug.on || left.value;
        this["_right"].visible = !debug.on || right.value;
        if (debug.on && !axes.value) this["_axes"].visible = false;
        if (this["_chart"]) this["_chart"].visible = !debug.on || chart.value;
    }
}

export const heightLimit = feature("height_limit");
const remaining = heightLimit.setting("remaining", { label: "Show Remaining Blocks", default: true });
export const near = heightLimit.setting("near", { label: "Show Only Near Limit", default: true });
const threshold = heightLimit.setting("threshold", { label: "Warning Distance", default: 10, min: 1, max: 64, showIf: () => near.value });
const above = cached(n => n === 0 ? "Height Limit" : n + (n === 1 ? " block left" : " blocks left"));
const limitLabel = cached(n => "Height Limit: " + n);
readout(heightLimit, { ax: .5, ay: 0, x: 0, y: 30 }, game => {
    const ceiling = game.world.maxY - 1, room = Math.max(0, ceiling - Math.floor(game.player.y) + 1);
    if (near.value && room > threshold.value) return "";
    return remaining.value ? above(room) : limitLabel(ceiling);
});

export const damageTint = feature("damage_tint");
const critical = damageTint.setting("health", { label: "Health Threshold", default: 8, min: 1, max: 20, format: value => value + " HP" });
const color = damageTint.setting("color", { label: "Tint Color", default: "#e21425", color: true });
const strength = damageTint.setting("strength", { label: "Maximum Opacity", default: 65, min: 10, max: 100, format: value => value + "%" });
export const warning = mod.hud("damage_tint", {
    anchor: "free",
    create: ui => ui.draw(0, 0, draw => {
        const { width, height } = ui.hud.scene;
        const count = 32, dx = width * .18 / count, dy = height * .18 / count;
        for (let i = 0; i < count; i++) {
            const x = i * dx, y = i * dy, w = width - 2 * x, h = height - 2 * y;
            const tint = rgba(color.value, (1 - i / count) ** 2);
            draw.rect(x, y, w, dy, tint);
            draw.rect(x, height - y - dy, w, dy, tint);
            draw.rect(x, y + dy, dx, h - 2 * dy, tint);
            draw.rect(width - x - dx, y + dy, dx, h - 2 * dy, tint);
        }
    }, { opacity: 0, layout: { width: "100%", height: "100%" } }),
    tick(node, game) {
        const hp = game.player.health;
        node.opacity = hp > 0 ? Math.max(0, 1 - hp / critical.value) * strength.value / 100 : 0;
    }
});
warning.visible = damageTint.on;
damageTint.enabled.onChange(on => { warning.visible = on; });
color.onChange(() => warning.node?.redraw());
