import { test, type TestContext } from "webcraft/test";
import { mod } from "webcraft";
import { drawnBy, placeOf, shownBy } from "./scene";
import { on } from "../src/client/core/moments";
import { markAt } from "../src/client/world/light";
import { inspect, fuse, horse as saddle } from "../src/client/world/register";
import { surface, borders, light } from "../src/client/world/terrain";
import { SolarMenu } from "../src/client/menu/SolarMenu";
import { mark } from "../src/client/menu/register";
import { places, pointCount } from "../src/client/world/places";
import { widgets } from "../src/client/core/widget";

function checkOverlays(t: TestContext) {
    const { player } = t.game, x = Math.floor(player.x), y = Math.floor(player.y), z = Math.floor(player.z);
    const marks = shownBy(t, "light").map(placeOf);
    t.check(marks.length > 0 && marks.every(([a, b, c]) => Math.abs(a - x) <= 5 && b === y && Math.abs(c - z) <= 5 && markAt(t.game, a, b, c) > 0),
        marks.length + " floors around the player are marked, and only those");
    const lines = shownBy(t, "borders");
    t.check(lines.length === 2 && lines.every(line => placeOf(line).join() === [x & ~15, y & ~1, z & ~15].join()), "rails are around this chunk");
}

// Sample just below the crosshair, while the drawing buffer is still available.
async function sample(t: TestContext, enabled: boolean) {
    light.enabled.set(enabled);
    await t.ticks(4);
    const canvas = t.game.renderer.canvasElement;
    const context = new OffscreenCanvas(40, 35).getContext("2d");
    return new Promise<Uint8ClampedArray>((resolve, reject) => {
        const stop = on("frame", () => {
            stop();
            queueMicrotask(() => {
                try {
                    context.drawImage(canvas, canvas.width / 2 - 20, canvas.height / 2 + 3, 40, 35, 0, 0, 40, 35);
                    resolve(context.getImageData(0, 0, 40, 35).data);
                } catch (error) { reject(error); }
            });
        });
    });
}
async function changedPixels(t: TestContext) {
    const before = await sample(t, false), after = await sample(t, true);
    let changed = 0;
    for (let i = 0; i < before.length; i += 4) {
        if (Math.abs(after[i] - before[i]) > 50) changed++;
    }
    return changed;
}

// Measure the same tick callbacks with a loaded, stationary scene. Rendering runs separately.
function measure(label: string, tick: () => void) {
    let peak = 0, total = 0;
    for (let i = 0; i < 1000; i++) {
        const start = performance.now();
        tick();
        const elapsed = performance.now() - start;
        total += elapsed;
        peak = Math.max(peak, elapsed);
    }
    mod.log(label + " 1000 samples: average " + (total / 1000).toFixed(4) + " ms, peak " + peak.toFixed(3) + " ms");
}

test("mark a place and read loaded terrain", async t => {
    const features = [places, surface, borders, light, inspect];
    const code = mark.binding;
    try {
        const before = pointCount(t.game);
        await t.press(code);
        t.check(!(t.game.menus.current instanceof SolarMenu), "disabled list stays shut");
        t.equal(pointCount(t.game), before, "disabled shortcut adds nothing");
        if (t.game.menus.current) {
            // A second mod can own the same default binding.
            await t.close();
            mark.binding = "KeyM";
        }
        for (const f of features) f.enabled.set(true);
        await t.press(mark.binding);
        t.check(t.game.menus.current instanceof SolarMenu && t.game.menus.current.topic === places, "shortcut opens the Solar waypoints page");
        await t.tap("Add");
        await t.close();
        const [x,y,z] = t.spot(3, 0);
        await t.setBlock(x, y, z, "gold_block");
        await t.look(x + .5, y + .5, z + .5);
        await t.ticks(30);
        const focus = widgets.find(w => w.feature === inspect).entry.node;
        t.equal(focus.opacity, 1, "target shown");
        await t.screenshot("terrain");
        await t.look(x + 1.5, y, z + .5);
        await t.screenshot("floors");
        checkOverlays(t);
        const map = widgets.find(w => w.feature === surface).entry;
        measure("Surface", () => map.options.tick(map.node, t.game));
        await t.press(mark.binding);
        await t.tap("Delete");
        await t.tap("Confirm");
        await t.close();
        await t.ticks(2);
        t.equal(widgets.find(w => w.feature === places).entry.node.opacity, 0, "marker removed");
        const chunk = Math.floor(t.game.player.x) >> 4, [first] = shownBy(t, "borders");
        await t.command("tp @s ~-5 ~ ~");
        await t.until(() => Math.floor(t.game.player.x) >> 4 < chunk, "crossed the west border");
        await t.ticks(3);
        checkOverlays(t);
        t.check(first === shownBy(t, "borders")[0], "the same rails follow the player");
        t.game.renderer.overlay.hudHidden = true;
        await t.ticks(2);
        t.check(!shownBy(t, "light").length && !shownBy(t, "borders").length, "they hide with the HUD");
        t.game.renderer.overlay.hudHidden = false;
        light.enabled.set(false);
        borders.enabled.set(false);
        t.check(!drawnBy(t, "light") && !drawnBy(t, "borders"), "both overlays released");
    } finally {
        mark.binding = code;
        t.game.renderer.overlay.hudHidden = false;
        for (const f of features) f.enabled.reset();
    }
});

test("a solid block hides a floor mark", async t => {
    const [x,y,z] = t.spot(4);
    try {
        await t.look(x + .5, y + .32, z + .5);
        const visible = await changedPixels(t);
        await t.screenshot("uncovered");
        await t.setBlock(x, y, z - 1, "blue_concrete");
        await t.screenshot("covered");
        const covered = await changedPixels(t);
        t.check(visible > 5, "unobstructed floor mark changes " + visible + " pixels");
        t.check(covered < visible / 5, "solid block leaves " + covered + " changed pixels");
    } finally { light.enabled.reset(); }
});

test("identify a horse under the crosshair", async t => {
    inspect.enabled.set(true);
    try {
        const [x,y,z] = t.spot(3, 0);
        const horse = await t.summon("horse", x, y, z, "{NoAI:1b,Tame:1b}");
        await t.look(horse.x, horse.y + 1, horse.z);
        await t.until(() => t.game.interaction.entityTarget?.entity === horse, "horse targeted");
        await t.ticks(3);
        await t.screenshot("mob");
        saddle.enabled.set(true);
        await t.click("right");
        await t.until(() => t.game.player.getRidingVehicle() === horse, "mounted horse");
        await t.until(() => widgets.find(w => w.feature === saddle).entry.node.frame.width > 0, "mount stats shown");
        await t.screenshot("horse");
        await t.press("sneak", 2);
    } finally { inspect.enabled.reset(); saddle.enabled.reset(); }
});

test("lit TNT has a countdown", async t => {
    fuse.enabled.set(true);
    try {
        await t.summon("tnt", ...t.spot(4, 0));
        await t.until(() => widgets.find(w => w.feature === fuse).entry.node.frame.width > 0, "countdown started", 2);
        await t.screenshot("fuse");
    } finally { fuse.enabled.reset(); }
});
