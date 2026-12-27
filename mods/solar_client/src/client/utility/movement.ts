import { Mixin } from "webcraft";
import { type GameSession, type LocalPlayer, PlayerController } from "webcraft/game";
import { whileOn } from "../core/moments";
import { readout } from "../core/readout";
import { feature } from "../core/feature";

export const latch = feature("latch");
const sprint = latch.setting("sprint", { label: "Toggle sprint", default: true });
const sneak = latch.setting("sneak", { label: "Toggle sneak", default: true });
class Hold {
    down = false;
    active = false;
    sample(pressed: boolean) {
        if (pressed && !this.down) this.active = !this.active;
        this.down = pressed;
        return this.active;
    }
    reset() { this.active = this.down = false; }
}
const run = new Hold(), crouch = new Hold();
function release() { run.reset(); crouch.reset(); }
latch.enabled.onChange(release);
sprint.onChange(() => run.reset());
sneak.onChange(() => crouch.reset());
readout(latch, { ax: 0, ay: 1, x: 0, y: 0 }, () =>
    run.active ? crouch.active ? "[Sprinting] [Sneaking]" : "[Sprinting]" : crouch.active ? "[Sneaking]" : "");

@Mixin
class ToggleInput extends PlayerController {
    override sample(game: GameSession, player: LocalPlayer) {
        super.sample(game, player);
        if (!latch.on) return;
        const { input } = this;
        if (sprint.value) input.sprint = run.sample(input.sprint);
        if (sneak.value) input.sneak = crouch.sample(input.sneak);
    }
}
whileOn(latch, "left", release);
