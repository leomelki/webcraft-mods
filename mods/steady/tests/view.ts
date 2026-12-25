import { test } from "webcraft/test";
import { strength } from "../src/client/mod";

test("speed does not change the view", async t => {
    const { player } = t.game;
    await t.command("effect give @s speed 30 4");
    strength.set(100);
    await t.until(() => player.getMovementFovModifier() > 1.05, "speed normally widens the view");
    strength.set(0);
    t.equal(player.getMovementFovModifier(), 1, "Steady View keeps it still");
    await t.command("effect clear @s");
});
