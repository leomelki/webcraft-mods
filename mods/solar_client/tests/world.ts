import { test, type TestContext } from "webcraft/test";
import { mod } from "webcraft";
import { on } from "../src/client/core/moments";
import { railsOverlay } from "../src/client/world/borders";
import type RenderableWorldObject from "/js/mc/renderer/engine/RenderableWorldObject";
import type RenderableObject from "/js/mc/renderer/engine/RenderableObject";
import { floorMarks } from "../src/client/world/light";
import { inspect, fuse, horse as saddle } from "../src/client/world/register";
import { surface, borders, light } from "../src/client/world/terrain";
import { SolarMenu } from "../src/client/menu/SolarMenu";
import { mark } from "../src/client/menu/register";
import { places, pointCount } from "../src/client/world/places";
import { widgets } from "../src/client/core/widget";

function visibleAt(t: TestContext, mesh: RenderableWorldObject, x: number, y: number, z: number) {
    const engine = t.game.renderer;
    const { scene } = engine as typeof engine & { scene: { otherElements: RenderableWorldObject[] } };
    return !!mesh && scene.otherElements.includes(mesh) && mesh.x === x && mesh.y === y && mesh.z === z &&
        (mesh as RenderableObject).prepareVisibility(engine.getCacheFrustum(), undefined, engine.sectionVisibility);
}

function checkMeshes(t: TestContext) {
    const { player } = t.game;
    const x = Math.floor(player.x), y = Math.floor(player.y), z = Math.floor(player.z);
    t.check(visibleAt(t, floorMarks.object, x, y, z), "floor mesh is in view at the player's feet");
    t.check(visibleAt(t, railsOverlay.object, x & ~15, y & ~1, z & ~15), "rails are in view in this chunk");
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
    const code = mark.code;
    try {
        const before = pointCount(t.game);
        await t.press(code);
        t.check(!(t.game.currentMenu instanceof SolarMenu), "disabled list stays shut");
        t.equal(pointCount(t.game), before, "disabled shortcut adds nothing");
        if (t.game.currentMenu) {
            // A second mod can own the same default binding.
            await t.close();
            mark.rebind("KeyM");
        }
        for (const f of features) f.enabled.set(true);
        await t.press(mark.code);
        t.check(t.game.currentMenu instanceof SolarMenu && t.game.currentMenu.topic === places, "shortcut opens the Solar waypoints page");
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
        checkMeshes(t);
        const rails = railsOverlay.object;
        // Recreate the previous matrix-only placement. Its drawing origin is right,
        // but the renderer tests the bounds at (0,0,0). The next tick restores it.
        const { x: rx, y: ry, z: rz } = rails;
        rails.teleport(0, 0, 0);
        rails.setViewMatrix([1,0,0,0, 0,1,0,0, 0,0,1,0, rx,ry,rz,1]);
        t.check(!visibleAt(t, rails, rx, ry, rz), "matrix-only placement fails the visibility check");
        await t.ticks(2);
        checkMeshes(t);
        const map = widgets.find(w => w.feature === surface).entry;
        measure("Surface", () => map.options.tick(map.node, t.game));
        measure("Dark floors", () => floorMarks.tick(t.game));
        await t.press(mark.code);
        await t.tap("Delete");
        await t.tap("Confirm");
        await t.close();
        await t.ticks(2);
        t.equal(widgets.find(w => w.feature === places).entry.node.opacity, 0, "marker removed");
        await t.command("tp @s ~-5 ~ ~");
        await t.until(() => Math.floor(t.game.player.x) < rx, "crossed the west border");
        await t.ticks(3);
        checkMeshes(t);
        t.check(rails === railsOverlay.object, "same mesh follows the player");
        light.enabled.set(false);
        borders.enabled.set(false);
        t.check(!railsOverlay.object && !floorMarks.object, "both overlays released");
    } finally {
        if (mark.code !== code) mark.rebind(code);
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
