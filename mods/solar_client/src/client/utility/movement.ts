import SessionLocalPlayer from "/js/mc/entities/player/modern/LocalPlayer";
import type { MovementInput } from "/js/mc/entities/player/PlayerPhysics";
import { Mixin } from "webcraft";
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
class ToggleInput extends SessionLocalPlayer {
    override simulate(input: MovementInput, yaw: number, pitch: number) {
        if (latch.on && input === this._movementInput) {
            if (sprint.value) input.sprint = run.sample(input.sprint);
            if (sneak.value) input.sneak = crouch.sample(input.sneak);
        }
        super.simulate(input, yaw, pitch);
    }
}
whileOn(latch, "left", release);
