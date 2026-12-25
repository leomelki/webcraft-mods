import type LocalPlayer from "/js/mc/entities/player/modern/LocalPlayer";
import { test } from "webcraft/test";
import { blur, frost, gui, heads, overlay, strength, tab, tabSize, zoom } from "../src/client/visuals/extra";

test("the GUI scale follows the game scale and restores it", async t => {
    const hud = t.game.renderer.overlay.hud;
    const width = hud.scene.width;
    try {
        zoom.set(75);
        t.equal(hud.scene.width, width, "a disabled override leaves the GUI alone");
        gui.enabled.set(true);
        t.check(Math.abs(hud.scene.width * .75 - width) < 1, "more of the HUD fits on the screen");
        await t.screenshot("gui-scale");
        gui.enabled.set(false);
        t.equal(hud.scene.width, width, "the native GUI scale returns");
    } finally { gui.enabled.reset(); zoom.reset(); }
});

test("the tab editor changes the real player list and restores it", async t => {
    const { game } = t, hud = game.renderer.overlay.hud, list = hud.playerList;
    const draw = () => list.update(game.world.playerList, game.scoreboard, hud.scene.width, true, game.ticks, performance.now(), () => 0);
    try {
        tabSize.set(80);
        heads.set(false);
        tab.enabled.set(true);
        draw();
        t.equal(list.layout.scale, .8, "the list is smaller");
        t.check(!list["_heads"].visible, "the head layer is hidden");
        tab.enabled.set(false);
        draw();
        t.check(list["_heads"].visible && list.layout.scale === 1, "the original list returns");
    } finally { tab.enabled.reset(); heads.reset(); tabSize.reset(); }
});

test("the frost overlay changes independently of the freeze timer", async t => {
    const hud = t.game.renderer.overlay.hud, player = t.game.player as LocalPlayer, before = player.frozenTicks;
    const visible = () => hud["_screenEffects"]["_frost"]?.visible;
    try {
        player.frozenTicks = 100;
        hud.updateScreenEffects(0);
        t.check(visible(), "frost is visible");
        overlay.enabled.set(true);
        frost.set(false);
        hud.updateScreenEffects(0);
        t.check(!visible() && player.frozenTicks === 100, "only the overlay changes");
        overlay.enabled.set(false);
        hud.updateScreenEffects(0);
        t.check(visible(), "frost returns");
    } finally {
        overlay.enabled.reset();
        frost.reset();
        player.frozenTicks = before;
        hud.updateScreenEffects(0);
    }
});

test("menu blur styles the pause background and preserves accessibility settings", async t => {
    const { game } = t, before = game.configuration.options.menuBlur;
    try {
        strength.set(7);
        blur.enabled.set(true);
        game.showMainMenu();
        t.equal(game["_menuBackground"].style.backdropFilter, "blur(7px)", "the pause background uses the custom radius");
        t.equal(game.configuration.options.menuBlur, before, "the game option stays unchanged");
    } finally {
        await t.close();
        blur.enabled.reset();
        strength.reset();
    }
});
