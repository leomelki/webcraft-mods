import { Mixin, rgba } from "webcraft";
import { CustomEntityModel, type Vector3 } from "webcraft/game";
import { feature } from "../core/feature";

const hurt = feature("hurt_color");
const color = hurt.setting("color", { label: "Colour", default: "#ff7a33", color: true });
const strength = hurt.setting("strength", {
    label: "Strength", default: 150, min: 0, max: 300, step: 10, format: value => value + "%"
});

/** Four factors for the texture, then the colour laid over it and how much of that. */
const tint = new Float32Array(8);
const mix = () => { tint.set(rgba(color.value).slice(0, 3) as number[], 4); };
color.onChange(mix);
mix();

@Mixin
class HurtFlash extends CustomEntityModel {
    override setColorTransform(data: ArrayLike<number>, secondSheetTint?: Vector3) {
        // The game lays pure red over a hurt model. Other colours belong to something else, such as a creeper about to burst.
        if (!hurt.on || data[7] === 0 || data[4] !== 1 || data[5] !== 0 || data[6] !== 0) return super.setColorTransform(data, secondSheetTint);
        for (let i = 0; i < 4; i++) tint[i] = data[i];
        tint[7] = Math.min(1, data[7] * strength.value / 100);
        super.setColorTransform(tint, secondSheetTint);
    }
}
