import { Mixin, WrapValue } from "webcraft";
import { Lightmap } from "webcraft/game";
import { feature } from "../core/feature";

const bright = feature("brightness");
const strength = bright.setting("strength", {
    label: "Strength", default: 8, min: 1.5, max: 30, step: .5, format: value => value + "×"
});

@Mixin
class BrightDark extends Lightmap {
    // The game lowers this value to 0 under the Darkness effect. A multiple of it stays dark.
    @WrapValue(Lightmap, "prepareFrame", "this._brightness =")
    solar_bright(original: () => number) { return bright.on ? original() * strength.value : original(); }
}
