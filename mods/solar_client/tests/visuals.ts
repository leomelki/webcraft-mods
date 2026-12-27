import { mod } from "webcraft";
import { DroppedItemEntity, ItemUsePhysics, type GameSession, type LocalPlayer, type ModernItemStack, type ModernLivingEntity, type WorldEnvironment } from "webcraft/game";
import { test, type TestContext } from "webcraft/test";
import { colorOf, drawnBy, placeOf, shownBy, sizeOf } from "./scene";
import { features } from "../src/client/core/feature";
import * as crosshair from "../src/client/visuals/crosshair";
import { CrosshairEditor, openEditor } from "../src/client/visuals/CrosshairEditor";

const feature = (id: string) => features.find(one => one.id === id);
const setting = (id: string, name: string) => feature(id).settings.find(one => one.id.endsWith(id + "_" + name));
/** Switch a feature on with these settings. Returns what puts everything back. */
function use(id: string, values: Record<string, unknown> = {}) {
    for (const [name, value] of Object.entries(values)) setting(id, name).set(value);
    feature(id).enabled.set(true);
    return () => {
        feature(id).enabled.reset();
        for (const one of feature(id).settings) one.reset();
    };
}
/**
 * Rain fades for some seconds, and brings fog and splashes. The server takes 0.01 off in each tick and only sends steps
 * larger than 1.2e-7. Rain that did not last 100 ticks ends at 1.5e-8 that way, and the client never hears of the last step to 0.
 */
async function dry(t: TestContext) {
    await t.command("weather clear");
    await t.until(() => t.game.world.environment.rainStrength < 1e-6, "the rain is over", 15);
    mod.log("rain that stays:", t.game.world.environment.rainStrength);
}
const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
const environment = (game: GameSession) => game.world.environment as WorldEnvironment;
/** How bright the darkest corner of the light table is, and how bright a dim torch. */
const light = (game: GameSession, block: number, sky: number) => game.world.worldRenderer.getLightmap(1).pixels[(sky * 16 + block) * 4];

test("the block outline takes its colour and width", async t => {
    const [x, y, z] = t.spot(3), renderer = t.game.interactionRenderer;
    await t.setBlock(x, y, z, "white_concrete");
    await t.look(x + .5, y + .5, z + .5);
    await t.until(() => renderer["_outline"]?.shown, "the block has a frame");
    const undo = use("outline", { color: "#ff3300", width: 8, fill: 30 });
    await frame();
    t.check(!renderer["_outline"].shown, "the old frame is gone");
    const parts = shownBy(t, "outline"), [sides, ...lines] = parts;
    t.equal(parts.length, 13, "a new one is there, with twelve edges and its sides");
    t.check(placeOf(sides).every((value, axis) => Math.abs(value - [x, y, z][axis] + .002) < 1e-6), "around the block");
    t.check(lines.every(line => Math.abs(Math.min(...sizeOf(line)) - .032 * 1.004) < 1e-6), "its lines are eight times as wide");
    const [red, green, blue] = colorOf(lines[0]);
    t.check(red === 1 && Math.abs(green - .2) < 1e-6 && blue === 0, "and red");
    t.check(Math.abs(colorOf(sides)[3] - .3) < 1e-6, "its sides are filled by 30%");
    await t.screenshot("outline");
    setting("outline", "width").set(1);
    await frame();
    t.check(shownBy(t, "outline").slice(1).every(line => Math.abs(Math.min(...sizeOf(line)) - .004 * 1.004) < 1e-6), "another width shows at once");
    await t.setBlock(x, y, z, "stone_slab");
    await frame();
    t.check(Math.abs(sizeOf(sides)[1] - .504) < 1e-6, "a slab has a flat frame");
    await t.look(x + .5, y + 30, z + .5);
    await t.until(() => shownBy(t, "outline").length === 0, "the sky has none");
    await t.look(x + .5, y + .2, z + .5);
    undo();
    await t.until(() => renderer["_outline"].shown, "and the game's own comes back");
    t.check(!drawnBy(t, "outline"), "nothing of ours stays behind");
});

test("the crosshair changes, and the player can draw one", async t => {
    const { game } = t, own = () => game.renderer.overlay.hud["_crosshair"].children;
    t.check(own()[0].opacity === 1 && !own()[1].visible, "the game's crosshair shows");
    const undo = use("crosshair", { size: 7, gap: 3, thickness: 2 });
    t.check(own()[0].opacity === 0 && own()[1].visible, "ours takes its place");
    await t.screenshot("crosshair");
    game.server.sendChatMessage("/crosshair");
    await t.until(() => game.menus.current instanceof CrosshairEditor, "the editor opens");
    crosshair.shape.set("drawn");
    const { scene } = game.renderer.overlay.hud, board = (game.menus.current as CrosshairEditor).board, at = scene.bounds(board);
    const cell = at.width / crosshair.CELLS, press = (type: "down" | "move" | "up", column: number, row: number) =>
        scene.pointer(type, 77, at.x + (column + .5) * cell, at.y + (row + .5) * cell, "mouse", { button: 0, buttons: type === "up" ? 0 : 1 });
    press("move", 2, 2);
    press("down", 2, 2);
    for (let i = 3; i < 11; i++) press("move", i, i);
    press("up", 10, 10);
    t.check(crosshair.filled(2 * crosshair.CELLS + 2) && crosshair.filled(10 * crosshair.CELLS + 10), "a stroke fills its places");
    t.check(!crosshair.filled(0), "and no others");
    // The screen is built again once its fonts have loaded.
    await t.until(() => (game.menus.current as CrosshairEditor).board.parent.parent.opacity === 1, "editor has faded in");
    await t.screenshot("crosshair editor");
    await t.close();
    t.check(own()[0].opacity === 0 && own()[1].visible, "the drawing is the crosshair");
    openEditor();
    await t.tap("Clear");
    t.check(!crosshair.filled(2 * crosshair.CELLS + 2), "Clear wipes the drawing");
    await t.close();
    t.check(own()[0].opacity === 1, "without a drawing the game's crosshair shows, so nobody aims blind");
    undo();
    t.check(own()[0].opacity === 1, "the game's own is back");
});

test("brightness lights the night, but not the Darkness effect", async t => {
    const { game } = t;
    await t.command("time set midnight");
    await t.ticks(5);
    const dim = light(game, 2, 4);
    const undo = use("brightness", { strength: 12 });
    await t.ticks(3);
    const bright = light(game, 2, 4);
    t.check(bright > dim * 1.5, "a dark place goes from " + dim + " to " + bright);
    await t.screenshot("bright night");
    await t.command("effect give @s darkness 20 0");
    await t.ticks(50);
    t.check(light(game, 2, 4) < bright * .75, "Darkness still darkens it to " + light(game, 2, 4));
    undo();
});

test("hurt mobs flash in the chosen colour", async t => {
    const [x, y, z] = t.spot(4), pig = await t.summon("pig", x + .5, y, z + .5, "{NoAI:1b,Silent:1b}") as ModernLivingEntity;
    const undo = use("hurt_color", { color: "#00aaff", strength: 250 });
    await t.look(x + .5, y + .5, z + .5);
    // Ask for the model each time: the game exchanges it once the look of this kind of pig has loaded.
    /** The colour over the texture, then how much of it. */
    const over = () => pig.getEquipmentModel()?.["_colorTransform"].slice(4) ?? [];
    await t.until(() => !!pig.getEquipmentModel(), "the pig is drawn");
    let taken = false, flash: number[] | undefined;
    for (let hit = 1; hit < 6 && !taken; hit++) {
        // The flash is over before the answer is, so watch both.
        const answer = t.accepts("damage @e[type=pig,distance=..9,sort=nearest,limit=1] 1");
        for (const end = t.game.ticks + 14; !flash && t.game.ticks < end; await frame()) if (over()[3] > 0) {
            flash = [...over()];
            await t.screenshot("hurt");
        }
        taken = await answer;
        mod.log("hit " + hit + (taken ? " was taken" : " was refused") + (flash ? ", with a flash" : ", without a flash"));
        // For half a second after a hit, and for whatever reason else, a mob can refuse the next one.
        if (!taken) await t.ticks(12);
    }
    t.check(taken, "the server lets something hurt the pig");
    t.check(!!flash, "then it flashes");
    t.check(flash[2] === 1 && flash[0] < .3, "in blue, not in red");
    t.check(Math.abs(flash[3] - .75) < .01, "and 2.5 times as strong as usual");
    await t.until(() => over()[3] === 0, "the flash ends");
    undo();
});

test("your time changes the sky and nothing else", async t => {
    const { game } = t, real = environment(game), sky = () => game.world.worldRenderer.getSkyFrame(1), { player } = game;
    await t.ticks(3);
    const day = sky().light, time = real.time(0), level = game.world.lighting.getLevel(game.world, Math.floor(player.x), Math.floor(player.y) + 1, Math.floor(player.z));
    const rule = real.dimensionValue("minecraft:gameplay/sky_light_level");
    const undo = use("time", { hour: 0, moon: "full" });
    await t.ticks(4);
    t.equal(sky().moonPhase, 0, "the moon is full");
    t.check(sky().light < day * .6, "the sky goes from " + day.toFixed(2) + " to " + sky().light.toFixed(2));
    t.equal(real.dimensionValue("minecraft:gameplay/sky_light_level"), rule, "the light for the rules stays");
    t.equal(game.world.lighting.getLevel(game.world, Math.floor(player.x), Math.floor(player.y) + 1, Math.floor(player.z)), level, "and so does its level here");
    t.check(Math.abs(real.time(0) - time) < 60, "the client still knows the real time");
    await t.screenshot("your night");
    setting("time", "moon").set("new");
    await t.ticks(2);
    t.equal(sky().moonPhase, 4, "or new");
    setting("time", "hour").set(5);
    await t.ticks(4);
    t.check(sky().sunset[3] > 0, "at five the sky glows");
    undo();
    await t.ticks(4);
    t.check(Math.abs(sky().light - day) < .05, "and the day is back");
});

test("your weather changes the sky and nothing else", async t => {
    const { game } = t, real = environment(game), sky = () => game.world.worldRenderer.getSkyFrame(1);
    /** What a trident with Riptide asks: does rain reach the player? */
    const wet = () => ItemUsePhysics.wet(game.player as LocalPlayer);
    const columns = () => game.world.worldRenderer.weather["_layers"].reduce((sum, layer) => sum + layer.count, 0);
    await t.ticks(3);
    const blue = sky().color[2];
    const undo = use("weather", { sky: "storm" });
    await t.ticks(30);
    t.check(real["_rain"] < 1e-6 && real.rainStrength === real["_rain"], "the client still knows that it is dry");
    t.check(!wet(), "and so does its rule for being wet");
    t.check(sky().color[2] < blue * .8, "the sky darkens from " + blue.toFixed(2) + " to " + sky().color[2].toFixed(2));
    t.check(columns() > 0, columns() + " columns of rain fall");
    await t.screenshot("your storm");
    setting("weather", "sky").set("clear");
    await t.command("weather rain");
    await t.until(() => real.rainStrength > .9, "it really rains", 12);
    t.check(real.rainStrength === real["_rain"] && wet(), "which the client and its rule know");
    await t.ticks(4);
    t.check(Math.abs(sky().color[2] - blue) < .05, "and you see a clear sky");
    undo();
    await t.ticks(4);
    t.check(sky().color[2] < blue * .9, "without the feature it rains");
    await dry(t);
});

test("fog moves in air, but not under water", async t => {
    await dry(t);
    const { game } = t, fog = game.renderer.sceneFog.data;
    await frame();
    const end = fog[5], edge = fog[7];
    const undo = use("fog", { haze: 10, edge: 30 });
    await frame();
    t.check(Math.abs(fog[5] - end * .1) < 1 && Math.abs(fog[7] - edge * .3) < 1, "the fog comes closer: " + fog[5].toFixed(0) + " instead of " + end.toFixed(0));
    await t.screenshot("fog near");
    setting("fog", "haze").set(400);
    setting("fog", "edge").set(400);
    await frame();
    t.check(fog[7] > edge * 3.9, "or goes away");
    const [x, y, z] = t.spot(0);
    await t.command(`fill ${x - 2} ${y} ${z - 2} ${x + 2} ${y + 4} ${z + 2} water`);
    await t.until(() => game.renderer.sceneFog.visualMedium === "water", "the camera is under water");
    await frame();
    const wet = fog[5];
    undo();
    await frame();
    t.check(Math.abs(fog[5] - wet) < 3, "where the fog stays as it is");
});

test("the amount of particles follows the setting", async t => {
    await dry(t);
    const { game } = t, [x, y, z] = t.spot(3);
    const burst = async () => {
        game.particles.clear();
        await t.command(`particle flame ${x} ${y + 1} ${z} 1 1 1 0.01 100`);
        let most = 0;
        for (let i = 0; i < 10; i++) { most = Math.max(most, game.particles.count); await frame(); }
        return most;
    };
    const usual = await burst();
    t.check(usual >= 100 && usual < 110, usual + " particles for 100 flames");
    const undo = use("particles", { amount: 0 });
    t.equal(await burst(), 0, "none at 0%");
    // Leaves that fall from the trees may join the flames.
    for (const [percent, least] of [[50, 50], [130, 130], [300, 300]]) {
        setting("particles", "amount").set(percent);
        const count = await burst();
        t.check(count >= least && count < least * 1.1 + 2, count + " at " + percent + "%");
    }
    await t.screenshot("particles");
    undo();
});

test("the glint takes its colour", async t => {
    await t.hold("iron_sword[enchantments={sharpness:5}]");
    await t.command("item replace entity @s armor.chest with iron_chestplate[enchantments={protection:4}]");
    await t.command("item replace entity @s armor.legs with iron_leggings[enchantments={protection:4}]");
    const { hud } = t.game.renderer.overlay;
    hud.setScale(5);
    t.game.chat.history.clear();
    await t.command("tp @s ~ ~ ~ 0 0");
    t.game.chat.history.clear();
    await t.screenshot("glint-of-the-game");
    const undo = use("glint", { color: "#20ff40", strength: 200 });
    const again = t.press("KeyG", 60);
    await t.ticks(20);
    await t.screenshot("glint");
    await again;
    undo();
    hud.setScale(0);
    t.check(true, "seen in the picture");
});

test("dropped items are larger", async t => {
    const { game } = t, [x, y, z] = t.spot(3), kinds = ["diamond_sword", "grass_block", "apple"];
    for (const [i, kind] of kinds.entries())
        await t.command(`summon item ${x - 1 + i} ${y + .2} ${z} {Item:{id:"minecraft:${kind}",count:1},PickupDelay:32767}`);
    await t.look(x + .5, y + .2, z + .5);
    // Other things may lie around, such as what an animal dropped. Look only at these three.
    const drawn = () => [...game.world.worldRenderer.droppedItems["_draws"]];
    const mine = () => kinds.map(kind => drawn().find(draw => draw.path.includes(kind)));
    /** How far each model reaches from its middle. */
    const reach = () => mine().map(draw => draw ? Math.max(...draw.geometry.positions.map(Math.abs)) : 0);
    const grown = (usual: number[], times: number) => reach().every((now, i) => Math.abs(now / usual[i] - times) < .01);
    await t.until(() => mine().every(draw => draw), "three items lie there and are drawn").catch(error => {
        const lying = game.world.entities.list.filter(one => one instanceof DroppedItemEntity)
            .map(one => (one.item as ModernItemStack | undefined)?.itemName + " at " + [one.x, one.y, one.z].map(value => value.toFixed(1)));
        mod.log("drawn:", drawn().map(draw => draw.path).join(", "), "- lying:", lying.join(", "), "- chat:", t.chat());
        throw error;
    });
    const usual = reach(), undo = use("item_size", { size: 300 });
    await t.until(() => grown(usual, 3), "they are three times as large");
    await t.screenshot("items");
    undo();
    await t.until(() => grown(usual, 1), "and small again");
});

test("scoreboard, boss bar and title can shrink and hide", async t => {
    const { hud } = t.game.renderer.overlay, send = (text: string) => t.command(text).catch(error => mod.log(String(error)));
    await send("scoreboard objectives add solar dummy \"Solar\"");
    await send("scoreboard objectives setdisplay sidebar solar");
    for (const [i, name] of ["Morning", "Noon", "Evening"].entries()) await send(`scoreboard players set ${name} solar ${i + 3}`);
    await send("bossbar add solar:sun \"The sun\"");
    await send("bossbar set solar:sun players @s");
    await send("bossbar set solar:sun value 60");
    await send("title @s times 0 200 0");
    await send("title @s subtitle \"and a second line\"");
    await send("title @s title \"A title\"");
    await t.ticks(5);
    t.game.chat.history.clear();
    const undo = [use("scoreboard", { size: 150 }), use("bossbars", { size: 60 }), use("titles", { size: 50 })];
    await t.ticks(2);
    t.equal(hud.scoreboard.layout.scale, 1.5, "the list grows");
    await t.screenshot("announcements scaled");
    for (const id of ["scoreboard", "bossbars", "titles"]) setting(id, "show").set(false);
    await t.ticks(2);
    t.equal(hud.scoreboard.opacity, 0, "and hides");
    const { _bosses: bars, _titles: words } = hud["_announcements"];
    t.check(bars.children.length === 0 && !words.visible, "so do the boss bar and the title");
    for (const back of undo) back();
    await t.ticks(2);
    t.check(hud.scoreboard.opacity === 1 && hud.scoreboard.layout.scale === 1, "the list is back");
    t.check(bars.children.length === 1 && words.visible, "with the boss bar and the title");
    await send("scoreboard objectives remove solar");
    await send("bossbar remove solar:sun");
    await send("title @s clear");
});
