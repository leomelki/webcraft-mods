import LocalPlayer from "/js/mc/entities/player/modern/LocalPlayer";
import PlayerViewFov from "/js/mc/entities/modern/PlayerViewFov";
import { Mixin, Priority } from "webcraft";
import { feature } from "../core/feature";

const view = feature("fov");
const share = (name: string, label: string) => view.setting(name, {
    label, default: 100, min: 0, max: 200, step: 5, format: value => value + "%"
});
const sprint = share("sprint", "Sprinting"), fly = share("fly", "Flying"), speed = share("speed", "Speed and slowness");
const bow = share("bow", "Drawing a bow");

/** What the game itself adds for flying, and for the 30% more speed of a sprint. */
const FLYING = 1.1, SPRINTING = 1.15;
const scaled = (part: number, percent: number) => 1 + (part - 1) * percent / 100;

@Mixin
class ChosenView extends LocalPlayer {
    // It takes the game's own value apart, so it has to come before mods that scale the whole of it.
    @Priority("base")
    override getMovementFovModifier() {
        const all = super.getMovementFovModifier();
        if (!view.on) return all;
        const flying = this.flying ? FLYING : 1, sprinting = this.sprinting ? SPRINTING : 1;
        // Whatever is left comes from effects and items.
        return scaled(flying, fly.value) * scaled(sprinting, sprint.value) * scaled(all / flying / sprinting, speed.value);
    }
}

@Mixin
class ChosenAim extends PlayerViewFov {
    static override usingItem(modifier: number, itemName: string | undefined, ticks: number, firstPerson: boolean) {
        const all = super.usingItem(modifier, itemName, ticks, firstPerson);
        return view.on && itemName === "minecraft:bow" ? modifier * scaled(all / modifier, bow.value) : all;
    }
}
