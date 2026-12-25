import type WebMC from "/js/mc/WebMC";
import Slot from "/js/mc/client/inventories/PlayerInventorySlot";
import type ComponentItemStack from "/js/mc/client/items/modern/ComponentItemStack";
import HudStatusEffects from "/js/mc/renderer/overlay/HudStatusEffects";
import { Mixin, Priority, type HudTools } from "webcraft";
import { feature, type Feature } from "../core/feature";
import { appearance } from "../core/readout";
import { Widget } from "../core/widget";
import { HUD_TEXT } from "../core/theme";
import { title } from "./format";
import { effectTimers } from "./timers";

const effects = feature("effects");
const hide = effects.setting("hide", { label: "Hide Modern Icons", default: true });
effectTimers(effects, (game, add) => {
    const icons = game.rules.statusEffectHud.icons;
    for (const [id, effect] of game.player.activeEffects) {
        const icon = icons[id];
        if (!icon || !effect.duration) continue;
        // The policy stores the registered name as namespace:mob_effect/path.
        const sprite = icon.sprite;
        let name = effectNames.get(sprite);
        if (!name) {
            name = sprite.replace(":mob_effect/", ":");
            effectNames.set(sprite, name);
        }
        add(name, effect.duration < 0 ? -1 : Math.ceil(effect.duration / 20), effect.amplifier + 1);
    }
});
const effectNames = new Map<string, string>();

@Mixin
class EffectVisibility extends HudStatusEffects {
    @Priority("limit_arguments")
    override update(source: Parameters<HudStatusEffects["update"]>[0], tick: number, visible = true) {
        super.update(source, tick, visible && !(effects.on && hide.value));
    }
}

const gear = feature("gear");
const slots = [-1, Slot.HEAD, Slot.CHEST, Slot.LEGS, Slot.FEET, Slot.OFF_HAND];
const showSlots = ["Held Item", "Helmet", "Chestplate", "Leggings", "Boots", "Off Hand"].map((name, i) =>
    gear.setting("slot_" + i, { label: name, default: true }));
const durability = gear.setting("durability", { label: "Damage Display", default: "remaining", choices: { remaining: "Remaining", percent: "Percent", off: "Off" } });
const facing = gear.setting("direction", { label: "List Mode", default: "vertical", choices: { vertical: "Vertical", horizontal: "Horizontal" } });
const low = gear.setting("low", { label: "Low Durability Indicator", default: true, showIf: () => durability.value !== "off" });
const threshold = gear.setting("threshold", { label: "Low Durability Threshold", default: 10, min: 1, max: 50, format: n => n + "%", showIf: () => low.value && durability.value !== "off" });
let revision = 0;
for (const setting of gear.settings) setting.onChange(() => { revision++; });

function equipmentCell(ui: HudTools) {
    const icon = ui.item("stone", { layout: { x: 29, y: 1 } });
    const text = ui.text("", { size: 8, color: HUD_TEXT, shadow: true, layout: { x: 26, pivotX: 1, y: 5 } });
    const cell = ui.group([icon, text],
        { visible: false, layout: { width: 46, height: 18 } });
    let last: ComponentItemStack, wear = -1, painted = -1;
    return { cell, show(stack: ComponentItemStack, index: number) {
        if (!stack) { cell.visible = false; last = undefined; return; }
        const row = facing.value === "horizontal";
        const x = row ? index * 29 : 0, y = row ? 0 : index * 19;
        if (cell.layout.y !== y || cell.layout.x !== x) cell.setLayout({ x, y });
        cell.visible = true;
        const remaining = stack.durability ? stack.durability - stack.data : -1;
        if (painted === revision && last === stack && remaining === wear) return;
        if (last !== stack || remaining !== wear) { icon.set(stack); last = stack; }
        const percent = remaining < 0 ? -1 : Math.ceil(remaining * 100 / stack.durability);
        text.text = percent < 0 || durability.value === "off" ? "" : durability.value === "percent" ? percent + "%" : String(remaining);
        text.color = low.value && percent <= threshold.value ? [1, .3, .3, 1] : HUD_TEXT;
        if (painted !== revision) {
            icon.setLayout({ x: row ? 6 : durability.value === "off" ? 0 : 29 });
            text.setLayout(row ? { x: 14, pivotX: .5, y: 19 } : { x: 26, pivotX: 1, y: 5 });
            cell.setLayout({ width: row ? 29 : 46, height: row ? 28 : 18 });
        }
        painted = revision;
        wear = remaining;
    } };
}
let cells: ReturnType<typeof equipmentCell>[];
new Widget(gear, { ax: 1, ay: 1, x: -3, y: -3, scale: 1 }, ui => {
    cells = slots.map(() => equipmentCell(ui));
    return ui.group(cells.map(one => one.cell), { layout: { width: 0, height: 0 } });
}, { tick(node, game) {
    const inv = game.player.inventory;
    let shown = 0;
    for (let i = 0; i < slots.length; i++) {
        const slot = slots[i];
        const stack = !showSlots[i].value ? undefined : (slot === -1 ? inv.itemInHand : inv.getItem(slot)) as ComponentItemStack;
        cells[i].show(stack, shown);
        if (stack) shown++;
    }
    // Without equipment it leaves its room to the others.
    const row = facing.value === "horizontal", compact = durability.value === "off";
    const width = !shown ? 0 : row ? shown * 29 : compact ? 16 : 46;
    const height = !shown ? 0 : row ? compact ? 18 : 28 : shown * 19;
    if (node.layout.height !== height || node.layout.width !== width) node.setLayout({ width, height });
} });

const item = feature("item_count");
export const choice = item.setting("item", { label: "Item ID", default: "diamond", maxLength: 80 });
const totems = feature("totems");
const arrows = feature("arrows");
const potions = feature("potions");
let lastInventory: WebMC["player"]["inventory"], tick = -1, selected = "", id = "", label = "";
export const counts = { item: 0, totems: 0, arrows: 0, potions: 0 };
function scan(game: WebMC) {
    const inv = game.player.inventory;
    if (tick === game.ticks && lastInventory === inv) return;
    lastInventory = inv;
    tick = game.ticks;
    counts.item = counts.totems = counts.arrows = counts.potions = 0;
    if (item.on && selected !== choice.value) {
        selected = choice.value;
        const key = selected.trim().toLowerCase();
        id = key.includes(":") ? key : "minecraft:" + key;
        label = title(id);
    }
    for (let i = Slot.HEAD; i <= Slot.OFF_HAND; i++) {
        const stack = inv.getItem(i) as ComponentItemStack;
        if (!stack) continue;
        const name = stack.itemName;
        if (item.on && name === id) counts.item += stack.amount;
        if (totems.on && name === "minecraft:totem_of_undying") counts.totems += stack.amount;
        if (arrows.on && (name === "minecraft:arrow" || name === "minecraft:spectral_arrow" || name === "minecraft:tipped_arrow")) counts.arrows += stack.amount;
        if (potions.on && (name === "minecraft:potion" || name === "minecraft:splash_potion" || name === "minecraft:lingering_potion")) counts.potions += stack.amount;
    }
}
// A paused world keeps its tick number while the user changes counter settings.
for (const one of [item, totems, arrows, potions]) one.enabled.onChange(() => { tick = -1; });
choice.onChange(() => { tick = -1; });
function counter(one: Feature, key: keyof typeof counts, y: number, iconName?: string) {
    const mode = one.setting("display", { label: "Display Mode", default: "icon", choices: { icon: "Icon", text: "Text" } });
    const empty = one.setting("hide_empty", { label: "Hide When Empty", default: false });
    const style = appearance(one);
    let value = -1, name = "", text = "", dirty = true, width = 0, height = 0;
    let icon: ReturnType<HudTools["item"]>, paint: ReturnType<HudTools["draw"]>;
    const refresh = () => { dirty = true; };
    style.watch(refresh);
    empty.onChange(refresh);
    mode.onChange(refresh);
    new Widget(one, { ax: 1, ay: 0, x: 0, y, scale: 1 }, ui => {
        dirty = true;
        name = "";
        icon = ui.item(iconName ?? "diamond", { layout: { x: 2, y: 1 } });
        paint = ui.draw(0, 0, draw => {
            if (!width) return;
            style.paint(draw, width, height);
            draw.text(text, icon.visible ? 21 : 3, (height - 8) / 2, { size: 8, shadow: style.shadow, color: style.color });
        });
        return ui.group([paint, icon], { layout: { width: 0, height: 0 } });
    }, { tick(node, game) {
        scan(game);
        const next = iconName ?? id;
        if (!dirty && value === counts[key] && name === next) return;
        dirty = false;
        value = counts[key];
        const visible = (key !== "item" || !!label) && (value > 0 || !empty.value);
        if (name !== next && next) icon.set(next);
        name = next;
        icon.visible = visible && mode.value === "icon";
        text = icon.visible ? String(value) : (key === "item" ? label : one.options.label) + ": " + value;
        width = visible ? game.renderer.overlay.hud.font.prepare(text, 8).width + (icon.visible ? 24 : 6) : 0;
        height = !visible ? 0 : icon.visible ? 18 : 12;
        node.setLayout({ width, height });
        paint.setLayout({ width, height });
        paint.redraw();
    } });
}
counter(item, "item", 5);
counter(totems, "totems", 6, "minecraft:totem_of_undying");
counter(arrows, "arrows", 7, "minecraft:arrow");
counter(potions, "potions", 8, "minecraft:potion");
