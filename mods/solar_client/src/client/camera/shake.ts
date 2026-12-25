import CameraDamageEffects, { type CameraDamageScalars } from "/js/mc/entities/modern/CameraDamageEffects";
import { Mixin } from "webcraft";
import { feature } from "../core/feature";

const shake = feature("shake");
const amount = shake.setting("amount", {
    label: "Tilt", default: 40, min: 0, max: 200, step: 5, format: value => value + "%"
});

@Mixin
class HurtShake extends CameraDamageEffects {
    static override write(actor: CameraDamageScalars | undefined, partialTicks: number, tiltStrength: number, destination: Float32Array) {
        return super.write(actor, partialTicks, shake.on ? tiltStrength * amount.value / 100 : tiltStrength, destination);
    }
}
