import { test } from "webcraft/test";
import { features } from "../src/client/core/feature";
import { widgets } from "../src/client/core/widget";
import { left, right } from "../src/client/hud/counters";
import { stopped } from "../src/client/combat/register";
import { hits, lastHit, attempts, landed } from "../src/client/combat/hits";
import { lights, trackMotion } from "../src/client/combat/keys";

const toggle = (id: string) => features.find(f => f.id === id).enabled;

test("movement and both clicks light up, stopwatch stops and clears", async t => {
    toggle("stopwatch").set(true);
    toggle("keys").set(true);
    try {
        await t.press("KeyJ");
        await t.press("forward", 5);
        t.check(lights[0] > 0, "forward lit up");
        await t.click("left");
        await t.click("right");
        t.check(left.rate(performance.now()) > 0 && right.rate(performance.now()) > 0, "both buttons counted");
        await t.press("KeyJ");
        t.check(stopped > 0, "timer held");
        await t.screenshot("solar-keys");
        const keys = widgets.find(w => w.feature.id === "keys");
        const mouse = keys.feature.settings.find(s => s.id.endsWith("_mouse"));
        const height = Number(keys.entry.node.layout.height);
        try {
            mouse.set(false);
            await t.ticks(2);
            t.equal(Number(keys.entry.node.layout.height), height - 19, "hiding mouse inputs removes their row");
            const tracker = keys.feature.settings.find(s => s.id.endsWith("_tracker"));
            try {
                tracker.set(true);
                trackMotion(15, 20);
                await t.ticks(2);
                t.equal(Number(keys.entry.node.layout.height), height, "mouse tracker takes a row");
            } finally { tracker.reset(); }
        } finally { mouse.reset(); }
        await t.press("KeyJ");
        t.equal(stopped, 0, "timer cleared");
        await t.until(() => lights.every(n => !n), "all lights fade");
    } finally {
        toggle("keys").reset();
        toggle("stopwatch").reset();
    }
});

test("melee hits need a confirmed target", async t => {
    const ids = ["combo", "hit_distance", "attack", "pvp_info"];
    try {
        for (const id of ids) toggle(id).set(true);
        await t.hold("wooden_sword");
        await t.click("left");
        t.equal(hits, 0, "air does not count");
        const [x,y,z] = t.spot(2);
        const mob = await t.summon("cow", x + .5, y, z + .5, "{NoAI:1b}");
        await t.ticks(14);
        await t.look(mob.x, mob.y + .8, mob.z);
        await t.click("left");
        await t.screenshot("solar-hit");
        await t.until(() => hits === 1, "a confirmed hit counts");
        t.check(attempts === 1 && landed === 1, "only the targeted attack counts toward accuracy");
        t.check(lastHit > 0 && lastHit < 4, "distance measured");
        await t.until(() => hits === 0, "streak expires");
    } finally {
        for (const id of ids) toggle(id).reset();
    }
});

test("item timer follows a thrown pearl", async t => {
    toggle("cooldowns").set(true);
    const entry = widgets.find(w => w.feature.id === "cooldowns").entry;
    try {
        await t.command("gamemode survival");
        await t.hold("ender_pearl", 2);
        await t.look(t.game.player.x, t.game.player.y + 10, t.game.player.z + 1);
        await t.click("right");
        await t.until(() => Number(entry.node.layout.width) > 0, "pearl on cooldown");
        t.equal(entry.node.layout.height, 42, "a pearl has a circular timer");
        await t.screenshot("solar-item-timer");
        await t.until(() => entry.node.layout.width === 0, "timer expires");
    } finally { toggle("cooldowns").reset(); }
});
