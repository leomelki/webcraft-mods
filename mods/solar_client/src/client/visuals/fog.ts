import type { FogView } from "/js/mc/renderer/fog/modern/FogFrame";
import { feature } from "../core/feature";

const fog = feature("fog");
const percent = { min: 10, max: 400, step: 10, format: (value: number) => value + "%" };
const haze = fog.setting("haze", { label: "Fog of weather and land", default: 200, ...percent });
const edge = fog.setting("edge", { label: "Fog at the edge of the world you see", default: 100, ...percent });

/** Move the fog that the game has just worked out. sky.ts calls this, because one method can only be changed in one file. */
export function moveFog(data: Float32Array, view: FogView) {
    // Fog that takes your sight as a rule of the game is not a matter of taste.
    if (!fog.on || view.medium !== "air" || view.blindnessTicks !== undefined || view.darknessBlend !== undefined || view.bossFog) return;
    const near = haze.value / 100, far = edge.value / 100;
    // Start and end of the fog, of the edge, then the ends for sky and clouds.
    data[4] *= near; data[5] *= near;
    data[6] *= far; data[7] *= far;
    data[8] *= near; data[9] *= near;
}
