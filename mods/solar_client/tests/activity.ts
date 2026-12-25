import { test } from "webcraft/test";
import { widgets } from "../src/client/core/widget";
import { heightLimit, near, damageTint, warning, actionBar, debug, left, pack, rise, tracker } from "../src/client/hud/activity";

test("pack name and item changes reflect real inventory, including gains and losses", async t => {
    const node = (id: string) => widgets.find(w => w.feature.id === id).entry.node;
    try {
        tracker.enabled.set(true);
        pack.enabled.set(true);
        await t.ticks(2);
        t.check(Number(node("pack_display").layout.width) > 0, "active pack shown");
        t.equal(node("tracker").layout.height, 0, "existing inventory ignored");
        await t.command("item replace entity @s hotbar.5 with cobblestone 7");
        await t.until(() => Number(node("tracker").layout.height) > 0, "item addition displayed");
        await t.command("item replace entity @s hotbar.5 with cobblestone 3");
        await t.until(() => Number(node("tracker").layout.height) > 20, "item loss displayed");
        t.game.chat.history.clear();
        await t.screenshot("tracker");
    } finally {
        tracker.enabled.reset();
        pack.enabled.reset();
        await t.command("item replace entity @s hotbar.5 with air");
    }
});

test("action bar and debug display restore the native HUD", async t => {
    const hud = t.game.renderer.overlay.hud, action = hud.chat["_action"], y = action.layout.y;
    try {
        actionBar.enabled.set(true);
        rise.set(14);
        t.equal(action.layout.y, y - 14, "action bar raised");
        actionBar.enabled.reset();
        t.equal(action.layout.y, y, "action bar restored");
        await hud.setDebugVisible(true);
        debug.enabled.set(true);
        left.set(false);
        const info = hud["_debug"];
        info.update(performance.now());
        t.check(!info["_left"].visible, "debug column hidden");
        debug.enabled.reset();
        info.update(performance.now());
        t.check(info["_left"].visible, "debug column restored");
    } finally {
        await hud.setDebugVisible(false);
        for (const setting of [rise, actionBar.enabled, debug.enabled, left]) setting.reset();
    }
});

test("low health and build height overlays follow the player", async t => {
    const hud = widgets.find(w => w.feature === heightLimit);
    const hp = t.game.player.health;
    try {
        heightLimit.enabled.set(true);
        damageTint.enabled.set(true);
        await t.ticks(2);
        t.equal(hud.entry.node.layout.width, 0, "limit stays hidden far below the ceiling");
        near.set(false);
        t.game.player.health = 2;
        await t.ticks(2);
        t.check(warning.node.opacity > .3 && Number(hud.entry.node.layout.width) > 0, "low health and build height are shown");
        await t.screenshot("damage-tint");
        t.game.player.health = hp;
        await t.ticks(2);
        t.equal(warning.node.opacity, 0, "tint clears after healing");
    } finally {
        t.game.player.health = hp;
        for (const setting of [damageTint.enabled, heightLimit.enabled, near]) setting.reset();
    }
});
