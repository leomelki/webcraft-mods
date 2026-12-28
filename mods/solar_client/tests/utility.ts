import { test } from "webcraft/test";
import { GUIContainer, HudItemTooltip, MenuScreen } from "webcraft/game";
import { scroll } from "../src/client/utility/tooltips";
import { preview } from "../src/client/utility/preview";
import { latch, quick, messages, notes } from "../src/client/utility/register";
import { chat, mask } from "../src/client/utility/chat";
import { photo } from "../src/client/utility/photo";
import { on } from "../src/client/core/moments";

test("clean screenshot restores the HUD", async t => {
    let hidden = 0;
    const stop = on("frame", game => { if (game.renderer.overlay.hudHidden) hidden++; });
    photo.enabled.set(true);
    try {
        await t.press("F8");
        await t.until(() => hidden > 0 && !t.game.renderer.overlay.hudHidden, "framed without HUD and restored");
        t.equal(hidden, 1, "just one hidden frame");
    } finally { photo.enabled.reset(); stop(); }
});

test("sneak latches until released", async t => {
    latch.enabled.set(true);
    try {
        await t.press("sneak", 3);
        await t.ticks(3);
        t.check(t.game.player.sneaking, "crouch held after key release");
        await t.press("sneak", 2);
        await t.until(() => !t.game.player.sneaking, "second press releases");
        await t.press("sprint", 3);
        await t.ticks(2);
        const walking = t.press("forward", 8);
        await t.until(() => t.game.player.sprinting, "sprint held while walking");
        await walking;
    } finally { latch.enabled.reset(); }
});

test("quick chat attempts once per press and rejects commands", async t => {
    const features = [quick, chat, mask, notes], { server } = t.game;
    try {
        for (const f of features) f.enabled.set(true);
        notes.settings[0].set("Take the south trail");
        messages[0].set("Trailhead");
        messages[1].set("/say NotSent");
        const count = (text: string) => t.chat().split(text).length - 1;
        await t.press("Comma", 4);
        await t.until(() => count("Trailhead") === 1, "the message is in the chat");
        await t.press("Period");
        await t.ticks(3);
        t.check(!t.chat().includes("NotSent"), "a command is not sent");
        t.equal(count("Trailhead"), 1, "one message per press");
        // A server can want a signature that is not ready yet.
        server.sendChatMessage = () => false;
        await t.press("Comma");
        await t.until(() => count("Quick chat not sent. Signed chat required.") === 1, "the player hears that it was not sent");
        t.equal(count("Trailhead"), 1, "and it is not in the chat");
        await t.command("tellraw @s " + JSON.stringify({ text: "Hello " + t.game.player.name }));
        t.equal(t.game.scoreboard.formatName(t.game.player.name), "Sunbeam", "standard label uses alias");
        await t.screenshot("quick");
    } finally {
        delete (server as Partial<typeof server>).sendChatMessage;
        for (const f of features) f.enabled.reset();
        notes.settings[0].reset();
        for (const m of messages) m.reset();
    }
});

test("inspect a packed shulker and scroll its contents", async t => {
    preview.enabled.set(true);
    scroll.enabled.set(true);
    try {
        await t.command("gamemode survival");
        const slots = Array.from({ length: 27 }, (_, i) => '{slot:' + i + ',item:{id:"minecraft:apple",count:2}}');
        await t.hold("shulker_box[container=[" + slots.join(",") + "]]");
        await t.press("inventory");
        const menu = t.game.menus.current as GUIContainer;
        await t.until(() => menu instanceof GUIContainer && menu.screen instanceof MenuScreen, "inventory open");
        const screen = menu.screen as MenuScreen;
        const [x,y] = screen.slotPoint(36);
        t.game.renderer.overlay.hud.scene.pointer("move", 77, x, y, "mouse", {});
        const tip = screen.children.find(node => node instanceof HudItemTooltip);
        await t.until(() => tip.visibleInTree && tip.frame.height > 260, "all 27 slots previewed");
        window.dispatchEvent(new WheelEvent("wheel", { deltaY: 100, cancelable: true }));
        await t.until(() => tip.frame.y < 0, "wheel reveals more lines");
        await t.screenshot("box");
        await t.close();
    } finally { preview.enabled.reset(); scroll.enabled.reset(); }
});
