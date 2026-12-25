import { test } from "webcraft/test";
import { features } from "../src/client/core/feature";
import { widgets } from "../src/client/core/widget";
import { counts, choice } from "../src/client/hud/inventory";
import * as counters from "../src/client/hud/counters";

const widget = (id: string) => widgets.find(one => one.feature.id === id);

const option = (id: string, name: string) => widget(id).feature.settings.find(s => s.id.endsWith("_" + name));

test("HUD style and coordinate switches resize live widgets", async t => {
    const cps = widget("cps").entry, coords = widget("position").entry;
    const brackets = option("cps", "brackets"), plate = option("cps", "plate"), rounded = option("cps", "rounded");
    const showY = option("position", "show_y"), reverse = option("fps", "reverse");
    try {
        await t.ticks(2);
        const width = Number(cps.node.layout.width), height = Number(coords.node.layout.height);
        brackets.set(true);
        plate.set(true);
        rounded.set(true);
        reverse.set(true);
        showY.set(false);
        await t.ticks(2);
        t.check(Number(cps.node.layout.width) > width, "brackets occupy space inside the background");
        t.equal(Number(coords.node.layout.height), height - 11, "a hidden axis does not leave a gap");
        await t.screenshot("hud-options");
    } finally {
        for (const setting of [brackets, plate, rounded, reverse, showY]) setting.reset();
    }
});

test("readouts count and can be moved", async t => {
    await t.until(() => counters.fps > 0, "frames are counted");
    await t.screenshot("readouts");
    const fps = widget("fps");
    fps.move({ ...fps.home, ax: 0, x: 40, y: 60 });
    t.equal(fps.entry.node.layout.x, 40, "the widget moved");
    await t.screenshot("moved");
    fps.reset();
    t.equal(fps.entry.node.layout.x, fps.home.x, "and went home");
});

test("a small viewport keeps a moved widget visible without losing the saved position", async t => {
    const fps = widget("fps"), hud = t.game.renderer.overlay.hud;
    const saved = { ax: 0, ay: 0, x: 208, y: 120, scale: 1.6 };
    try {
        fps.move(saved);
        hud.setScale(3.4);
        await t.ticks(3);
        const box = hud.scene.bounds(fps.entry.node), screen = hud.scene.bounds(hud.scene.root);
        t.check(box.x + box.width <= screen.x + screen.width + .5 && box.y + box.height <= screen.y + screen.height + .5, "the rendered widget fits");
        t.equal(fps.place.x, 208, "the saved position stays intact");
        hud.setScale(1);
        await t.ticks(3);
        t.equal(fps.entry.node.layout.x, 208, "the original position returns");
    } finally { hud.setScale(0); fps.reset(); }
});

test("a switched off feature is hidden", async t => {
    const { enabled } = features.find(one => one.id === "fps");
    enabled.set(false);
    t.check(!widget("fps").entry.node.visible, "it is hidden");
    enabled.reset();
    t.check(widget("fps").entry.node.visible, "it is back");
});

test("equipment, effects and a shared count follow real items", async t => {
    const ids = ["gear", "effects", "item_count", "arrows", "totems", "potions"];
    const row = option("gear", "direction"), percent = option("gear", "durability"), compact = option("effects", "compact");
    const hide = widget("effects").feature.settings.find(one => one.id.endsWith("_hide"));
    try {
        for (const id of ids) widget(id).feature.enabled.set(true);
        await t.ticks(2);
        t.equal(widget("gear").entry.node.layout.width, 0, "empty equipment takes no space");
        hide.set(true);
        choice.set("arrow");
        await t.hold("diamond_sword[damage=15]");
        await t.command("item replace entity @s weapon.offhand with totem_of_undying");
        await t.command("item replace entity @s armor.head with iron_helmet");
        await t.command("item replace entity @s hotbar.3 with potion");
        await t.command("item replace entity @s hotbar.1 with arrow 9");
        await t.command("item replace entity @s hotbar.2 with spectral_arrow 2");
        await t.command("effect give @s speed 40 1");
        await t.until(() => Number(widget("effects").entry.node.layout.width) > 0, "effect timer visible");
        t.game.chat.history.clear();
        await t.ticks(2);
        await t.screenshot("solar-inventory");
        t.check(widget("gear").entry.node.frame.width > 0, "equipment appears");
        t.check(widget("effects").place.ax === 0 && widget("gear").place.ax === 1 && widget("gear").place.ay === 1, "effects stay on the left and equipment in the bottom right");
        const lane = ["item_count", "totems", "arrows", "potions"].map(id => widget(id).entry.node.frame);
        t.check(lane.every((box, i) => !i || box.y >= lane[i - 1].y + lane[i - 1].height), "inventory widgets stack without overlap");
        row.set("horizontal");
        percent.set("percent");
        compact.set(true);
        await t.ticks(2);
        t.check(widget("gear").entry.node.frame.width > widget("gear").entry.node.frame.height, "the equipment row fits its three items");
        t.equal(widget("effects").entry.node.layout.height, 13, "compact effects use one line");
        await t.screenshot("hud-compact");
        t.equal(counts.item, 9, "plain arrows");
        t.equal(counts.arrows, 11, "arrows including spectral");
        t.check(counts.totems > 0, "offhand totem counted");
        t.equal(counts.totems, t.count("totem_of_undying"), "all carried totems");
        t.equal(counts.potions, 1, "potion");
        await t.command("item replace entity @s hotbar.1 with air");
        await t.until(() => counts.item === 0 && counts.arrows === 2, "the selected count falls independently");
        await t.command("effect clear @s");
        await t.until(() => widget("effects").entry.node.layout.width === 0, "empty list disappears");
    } finally {
        row.reset();
        percent.reset();
        compact.reset();
        hide.reset();
        choice.reset();
        for (const id of ids) widget(id).feature.enabled.reset();
    }
});

test("view, session and world data follow the player", async t => {
    const ids = ["compass", "clock", "angles", "ping", "day", "play_time", "world_name", "speed", "saturation", "memory"];
    try {
        for (const id of ids) widget(id)?.feature.enabled.set(true);
        await t.command("time set 50000");
        await t.look(t.game.player.x + 5, t.game.player.y + 3, t.game.player.z);
        await t.press("forward", 8);
        await t.ticks(2);
        await t.screenshot("solar-world");
        for (const id of ["day", "angles", "speed", "play_time", "saturation"]) {
            t.check(Number(widget(id).entry.node.layout.width) > 10, id + " has a value");
        }
    } finally {
        for (const id of ids) widget(id)?.feature.enabled.reset();
    }
});
