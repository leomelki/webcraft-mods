import CameraDamageEffects from "/js/mc/entities/modern/CameraDamageEffects";
import EntityView from "/js/mc/entities/modern/EntityView";
import type LocalPlayer from "/js/mc/entities/player/modern/LocalPlayer";
import { CameraView } from "/js/mc/client/GameSettings";
import type WebMC from "/js/mc/WebMC";
import { mod } from "webcraft";
import { test } from "webcraft/test";
import { features } from "../src/client/core/feature";

const feature = (id: string) => features.find(one => one.id === id);
const setting = (id: string, name: string) => feature(id).settings.find(one => one.id.endsWith(id + "_" + name));

/** Lends the game the pointer and the keyboard focus, which a test page never has, while real events are sent. */
function pointer(game: WebMC) {
    const { host } = game, canvas = game.renderer.canvasElement, before = host?.ownsKeyboard;
    const lend = (send: () => void) => {
        Object.defineProperty(document, "pointerLockElement", { configurable: true, get: () => canvas });
        Object.defineProperty(document, "hasFocus", { configurable: true, value: () => true });
        if (host) host.ownsKeyboard = () => true;
        try { send(); } finally {
            delete (document as { pointerLockElement?: unknown }).pointerLockElement;
            delete (document as { hasFocus?: unknown }).hasFocus;
            if (host) host.ownsKeyboard = before;
        }
    };
    const move = (movementX: number, movementY = 0) =>
        document.dispatchEvent(new MouseEvent("mousemove", { movementX, movementY, bubbles: true }));
    return {
        // The game ignores the first movement after it gets the pointer.
        move: (x: number, y = 0) => lend(() => { window.dispatchEvent(new Event("focus")); move(1); move(x, y); }),
        wheel: (deltaY: number) => lend(() => { document.body.dispatchEvent(new WheelEvent("wheel", { deltaY, bubbles: true, cancelable: true })); })
    };
}
const frame = () => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
/** Where the camera looks, in the degrees that the server uses. */
const cameraYaw = (game: WebMC) => ((180 - game.renderer.camera.rotation[1] * 180 / Math.PI) % 360 + 540) % 360 - 180;
const cameraPitch = (game: WebMC) => -game.renderer.camera.rotation[2] * 180 / Math.PI;

test("zoom comes closer, follows the wheel and slows the mouse", async t => {
    const { game } = t, player = game.player as LocalPlayer, { camera } = game.renderer, mouse = pointer(game);
    await t.setBlock(...t.spot(7), "gold_block");
    // This is the first test in a new world, where the view may still be settling.
    let seen = NaN;
    await t.until(async () => { const last = seen; seen = camera.fov; await t.ticks(3); return camera.fov === last; }, "the view rests");
    const wide = camera.fov;
    mouse.move(100);
    const plain = player.networkYaw;
    t.check(plain > 1, "the mouse turns the player by " + plain.toFixed(1) + " degrees");
    await t.look(t.spot(7)[0] + .5, t.spot(7)[1] + .5, t.spot(7)[2] + .5);
    let held = t.press("KeyC", 60);
    await t.until(() => camera.fov < wide / 3.5, "the view is about four times narrower");
    const near = camera.fov, before = player.networkYaw;
    mouse.move(100);
    const slow = player.networkYaw - before;
    t.check(slow > plain * .2 && slow < plain * .32, "the same movement turns only " + slow.toFixed(1) + " degrees");
    mouse.wheel(-100);
    mouse.wheel(-100);
    await t.until(() => camera.fov < near * .75, "the wheel comes closer");
    t.equal(player.inventory.selectedSlot, 0, "the hotbar stays");
    await t.screenshot("zoom");
    await held;
    await t.until(() => camera.fov === wide, "letting go brings the view back");
    mouse.wheel(100);
    await t.ticks(2);
    t.equal(player.inventory.selectedSlot, 1, "then the wheel moves the hotbar again");

    feature("zoom").enabled.set(false);
    held = t.press("KeyC", 6);
    await t.ticks(3);
    t.equal(camera.fov, wide, "a zoom that is off does nothing");
    await held;
    feature("zoom").enabled.reset();
});

test("a smooth zoom mouse arrives at the same place", async t => {
    const { game } = t, player = game.player as LocalPlayer, mouse = pointer(game);
    setting("zoom", "smooth").set(true);
    const held = t.press("KeyC", 50), { camera } = game.renderer;
    await t.until(() => camera.fov < 21, "the view is narrow");
    const from = player.networkYaw;
    mouse.move(200);
    const first = player.networkYaw - from;
    await t.ticks(20);
    const all = player.networkYaw - from;
    t.check(first === 0 && all > 2, "the player turns " + all.toFixed(1) + " degrees, a little later");
    await held;
    setting("zoom", "smooth").reset();
});

test("free look turns only the camera", async t => {
    const { game } = t, player = game.player as LocalPlayer, mouse = pointer(game);
    const { networkYaw, networkPitch, yaw } = player;
    const held = t.press("KeyV", 70);
    await t.ticks(2);
    t.equal(game.gameSettings.cameraView, CameraView.THIRD_PERSON, "the view is from behind");
    for (let i = 0; i < 6; i++) mouse.move(100, 20);
    await frame();
    const turned = cameraYaw(game);
    t.check(Math.abs(turned) > 30, "the camera turned by " + turned.toFixed(0) + " degrees");
    t.check(cameraPitch(game) > 5, "and looks down by " + cameraPitch(game).toFixed(0));
    t.equal(player.networkYaw, networkYaw, "the direction for the server did not change");
    t.equal(player.networkPitch, networkPitch, "nor how far up it looks");
    t.equal(player.yaw, yaw, "the player did not turn");
    await t.screenshot("free look");
    t.check(await t.accepts("execute if entity @s[y_rotation=-1..1,x_rotation=-1..1]"), "the server saw no turn");
    await held;
    await t.until(() => Math.abs(cameraYaw(game)) < .1 && Math.abs(cameraPitch(game)) < .1, "the camera comes back");
    t.equal(game.gameSettings.cameraView, CameraView.FIRST_PERSON, "to the first view");
    mouse.move(100);
    t.check(player.networkYaw > networkYaw + 1, "and the mouse turns the player again");
});

test("walking goes on while looking around", async t => {
    const { game } = t, player = game.player as LocalPlayer, mouse = pointer(game), { x, z } = player;
    const held = t.press("KeyV", 30), walk = t.press("forward", 16);
    await t.ticks(3);
    mouse.move(500);
    await walk;
    t.check(player.z > z + 1.5 && Math.abs(player.x - x) < .05, "the player walked straight on");
    await held;
});

test("switching free look off gives the camera back", async t => {
    const { game } = t, mouse = pointer(game), held = t.press("KeyV", 20);
    await t.ticks(2);
    mouse.move(400);
    feature("freelook").enabled.set(false);
    await frame();
    t.check(Math.abs(cameraYaw(game)) < .1, "the camera looks where the player looks");
    t.equal(game.gameSettings.cameraView, CameraView.FIRST_PERSON, "in the first view");
    await held;
    feature("freelook").enabled.reset();
});

test("a key can switch instead of being held", async t => {
    const { camera } = t.game.renderer, wide = camera.fov;
    setting("zoom", "sticky").set(true);
    await t.press("KeyC");
    await t.until(() => camera.fov < 21, "one press zooms");
    await t.ticks(5);
    t.check(camera.fov < 21, "and it stays without the key");
    await t.press("KeyC");
    await t.until(() => camera.fov === wide, "the next press ends it");
    setting("zoom", "sticky").reset();
});

test("quick looks last as long as their key", async t => {
    const { game } = t, player = game.player as LocalPlayer, { gameSettings } = game, { networkYaw } = player;
    let held = t.press("KeyX", 24);
    await t.ticks(3);
    t.check(Math.abs(cameraYaw(game)) > 179, "the camera looks over the shoulder");
    t.equal(player.networkYaw, networkYaw, "but the player does not");
    await t.screenshot("over the shoulder");
    await held;
    await frame();
    t.check(Math.abs(cameraYaw(game)) < .1, "and looks ahead again");
    held = t.press("KeyG", 24);
    await t.ticks(3);
    t.equal(gameSettings.cameraView, CameraView.REVERSE_THIRD_PERSON, "the front is shown");
    await held;
    await frame();
    t.equal(gameSettings.cameraView, CameraView.FIRST_PERSON, "the view is back");
    held = t.press("KeyB", 4);
    await t.ticks(2);
    t.equal(gameSettings.cameraView, CameraView.THIRD_PERSON, "then from behind");
    await held;
    await frame();
    t.equal(gameSettings.cameraView, CameraView.FIRST_PERSON, "and back again");
});

test("the field of view answers to its settings", async t => {
    const { camera } = t.game.renderer, wide = camera.fov;
    const run = async () => {
        const sprint = t.press("sprint", 14), walk = t.press("forward", 14);
        await t.ticks(12);
        const { fov } = camera;
        await sprint;
        await walk;
        await t.until(() => Math.abs(camera.fov - wide) < .01, "the view rests again");
        return fov;
    };
    // Another mod may keep the view still already. Then there is nothing left to scale.
    const usual = await run(), widens = usual > wide * 1.02;
    mod.log("sprinting", wide.toFixed(1) + " to " + usual.toFixed(1));
    feature("fov").enabled.set(true);
    t.check(Math.abs(await run() - usual) < .5, "100% is what the game does");
    setting("fov", "sprint").set(0);
    t.check(Math.abs(await run() - wide) < .5, "0% keeps the view still");
    setting("fov", "sprint").set(200);
    if (widens) t.check(await run() > wide + (usual - wide) * 1.6, "200% widens it more");
    setting("fov", "sprint").reset();
    await t.command("effect give @s speed 10 4");
    await t.ticks(20);
    if (widens) t.check(camera.fov > wide * 1.2, "speed widens the view");
    setting("fov", "speed").set(0);
    await t.until(() => Math.abs(camera.fov - wide) < .5, "0% for speed takes that away");
    setting("fov", "speed").reset();
    feature("fov").enabled.reset();
});

test("the hurt shake answers to its setting", async t => {
    const { game } = t, player = game.player as LocalPlayer, tilt = new Float32Array(4);
    const angle = () => {
        CameraDamageEffects.write(EntityView.damage(EntityView.actor(player)), 0, 1, tilt);
        return Math.abs(tilt[2]);
    };
    await t.command("gamemode survival");
    await t.command("damage @s 1");
    await t.until(() => angle() > .5, "a hit tilts the camera");
    await t.ticks(20);
    feature("shake").enabled.set(true);
    setting("shake", "amount").set(0);
    let most = 0;
    const { health } = player;
    await t.command("damage @s 1");
    await t.until(() => { most = Math.max(most, angle()); return player.health < health; }, "the next hit arrives");
    t.equal(most, 0, "without a tilt");
    setting("shake", "amount").reset();
    feature("shake").enabled.reset();
});
