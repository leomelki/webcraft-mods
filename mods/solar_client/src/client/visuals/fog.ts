import { Mixin } from "webcraft";
import { FogFrame, type FogView, type WorldEnvironment } from "webcraft/game";
import { feature } from "../core/feature";

const fog = feature("fog");
const percent = { min: 10, max: 400, step: 10, format: (value: number) => value + "%" };
const haze = fog.setting("haze", { label: "Fog of weather and land", default: 200, ...percent });
const edge = fog.setting("edge", { label: "Fog at the edge of the world you see", default: 100, ...percent });

@Mixin
class MovedFog extends FogFrame {
    override update(environment: WorldEnvironment, view: FogView) {
        super.update(environment, view);
        // Fog that takes your sight as a rule of the game is not a matter of taste.
        if (!fog.on || view.medium !== "air" || view.blindnessTicks !== undefined || view.darknessBlend !== undefined || view.bossFog) return;
        const { data } = this, near = haze.value / 100, far = edge.value / 100;
        // Start and end of the fog, of the edge, then the ends for sky and clouds.
        data[4] *= near; data[5] *= near;
        data[6] *= far; data[7] *= far;
        data[8] *= near; data[9] *= near;
    }
}
